// The local database: a port of class Database (typetracker.py) on top of IndexedDB.
// One IndexedDB database per account ("guest" when signed out, else the uid):
//   tests  - every test (and practice drill) with its key stats and words embedded
//   meta   - small key/value facts (last sync time, last wipe seen...)
//   outbox - changes waiting to be sent to Firestore (replayed in order when online)
// Every query the pages need runs on the in-memory copy, so pages never wait on disk.

import { isoLocal, wordKey } from "./core.js";

const FIXED_RUN = 4;   // clean attempts in a row that count as "fixed"

function req(r) {
  return new Promise((res, rej) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

function openDb(name) {
  const r = indexedDB.open(name, 1);
  r.onupgradeneeded = () => {
    const db = r.result;
    db.createObjectStore("tests", { keyPath: "id" });
    db.createObjectStore("meta");
    db.createObjectStore("outbox", { autoIncrement: true });
  };
  return req(r);
}

/** A new, unique, sortable id for a test made in this browser. */
export function newTestId(ts) {
  const rand = Math.random().toString(36).slice(2, 8);
  return `w-${ts.replace(/[-:T]/g, "")}-${rand}`;
}

export class Store {
  constructor(ns) {
    this.ns = ns;
    this.tests = new Map();
    this.listeners = new Set();
    this._cache = null;
  }

  async open() {
    this.db = await openDb(`typetracker-${this.ns}`);
    const rows = await req(this.db.transaction("tests").objectStore("tests").getAll());
    for (const t of rows) this.tests.set(t.id, t);
    this._dirty();
    return this;
  }

  close() {
    this.db?.close();
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _dirty(emit = false) {
    this._cache = null;
    if (emit) for (const fn of this.listeners) fn();
  }

  // ------------------------------------------------------------ meta / outbox
  async getMeta(key, dflt = null) {
    const v = await req(this.db.transaction("meta").objectStore("meta").get(key));
    return v === undefined ? dflt : v;
  }

  async setMeta(key, value) {
    await req(this.db.transaction("meta", "readwrite").objectStore("meta").put(value, key));
  }

  async queue(op) {
    await req(this.db.transaction("outbox", "readwrite").objectStore("outbox").add(op));
  }

  async outbox() {
    const tx = this.db.transaction("outbox");
    const os = tx.objectStore("outbox");
    const [keys, vals] = await Promise.all([req(os.getAllKeys()), req(os.getAll())]);
    return keys.map((k, i) => ({ key: k, op: vals[i] }));
  }

  async dropOutbox(keys) {
    const tx = this.db.transaction("outbox", "readwrite");
    const os = tx.objectStore("outbox");
    for (const k of keys) os.delete(k);
    await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
  }

  // ------------------------------------------------------------ writes
  async _put(list) {
    const tx = this.db.transaction("tests", "readwrite");
    const os = tx.objectStore("tests");
    for (const t of list) os.put(t);
    await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
  }

  /** Save a finished test (or drill). t: {mode, wpm, raw, acc, pace, keys, words, practice} */
  async add(t) {
    const ts = t.ts || isoLocal();
    const test = {
      id: t.id || newTestId(ts), ts, mode: t.mode ?? 0, wpm: t.wpm ?? 0, raw: t.raw ?? 0, acc: t.acc ?? 0,
      pace: t.pace || null, keys: t.keys || {}, words: t.words || [], practice: !!t.practice,
      source: t.source || "web",
    };
    this.tests.set(test.id, test);
    await this._put([test]);
    await this.queue({ op: "set", id: test.id });
    this._dirty(true);                // after the outbox write, so the sync it starts sees it
    return test.id;
  }

  /** Tests that came from somewhere else (the cloud, an import). No outbox unless asked. */
  async upsertMany(list, { queue = false, emit = true } = {}) {
    for (const t of list) this.tests.set(t.id, t);
    await this._put(list);
    if (queue) {
      const tx = this.db.transaction("outbox", "readwrite");
      const os = tx.objectStore("outbox");
      for (const t of list) os.add({ op: "set", id: t.id });
      await new Promise((res) => { tx.oncomplete = res; });
    }
    this._dirty(emit);
  }

  async removeLocal(ids, emit = true) {
    const tx = this.db.transaction("tests", "readwrite");
    const os = tx.objectStore("tests");
    for (const id of ids) {
      this.tests.delete(id);
      os.delete(id);
    }
    await new Promise((res) => { tx.oncomplete = res; });
    this._dirty(emit);
  }

  async delete(id) {
    await this.removeLocal([id], false);
    await this.queue({ op: "delete", id });
    this._dirty(true);
  }

  /** Wipe every test and every key stat (a completely fresh start). */
  async clear({ queue = true } = {}) {
    const ids = [...this.tests.keys()];
    this.tests.clear();
    await req(this.db.transaction("tests", "readwrite").objectStore("tests").clear());
    if (queue) {
      await req(this.db.transaction("outbox", "readwrite").objectStore("outbox").clear());
      await this.queue({ op: "wipe", ids });
    }
    this._dirty(true);
  }

  // ------------------------------------------------------------ queries
  _build() {
    if (this._cache) return this._cache;
    const sorted = [...this.tests.values()].sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : a.id < b.id ? -1 : 1));
    const all = sorted.filter((t) => !t.practice);
    this._cache = { sorted, all };
    return this._cache;
  }

  /** Every saved test (drills excluded), oldest first: {id, ts, mode, wpm, raw, acc} */
  all() {
    return this._build().all;
  }

  get(id) {
    return this.tests.get(id);
  }

  bestRun(mode) {
    let best = null;
    for (const t of this.all()) {
      if (t.mode !== mode) continue;
      if (!best || t.wpm > best.wpm || (t.wpm === best.wpm && t.ts > best.ts)) best = t;
    }
    if (!best) return null;
    return [best.wpm, Array.isArray(best.pace) ? best.pace : null];
  }

  _sum(tests, filterCh = null) {
    const out = {};
    for (const t of tests) {
      for (const [ch, s] of Object.entries(t.keys || {})) {
        if (filterCh && !filterCh.includes(ch)) continue;
        const o = (out[ch] ||= [ch, 0, 0, 0, 0]);
        o[1] += s[0]; o[2] += s[1]; o[3] += s[2]; o[4] += s[3];
      }
    }
    // in character order, like SQLite's GROUP BY ch (it decides ties in the weak-key lists)
    return Object.values(out).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  }

  keyTotals() {
    const c = this._build();
    return (c.keyTotals ||= this._sum(c.all));
  }

  /** Per-key totals for tests taken between two days (inclusive). */
  keyWindow(first, last) {
    return this._sum(this.all().filter((t) => {
      const d = t.ts.slice(0, 10);
      return d >= first && d <= last;
    }));
  }

  /** [[day, hits, misses, lat_sum, lat_n]] for one key (array of chars) or all keys. */
  keyDaily(chars = null) {
    const days = new Map();
    for (const t of this.all()) {
      const d = t.ts.slice(0, 10);
      const o = days.get(d) || [d, 0, 0, 0, 0];
      for (const [ch, s] of Object.entries(t.keys || {})) {
        if (chars && !chars.includes(ch)) continue;
        o[1] += s[0]; o[2] += s[1]; o[3] += s[2]; o[4] += s[3];
      }
      days.set(d, o);
    }
    return [...days.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  }

  /** {word: [missed?, ...] oldest first} for every word missed at least minMiss times. */
  _wordHistory(minMiss = 2) {
    const c = this._build();
    if (!c.wordHist) {
      const hist = new Map();
      for (const t of c.sorted) {
        for (const [w, m] of t.words || []) {
          if (!hist.has(w)) hist.set(w, []);
          hist.get(w).push(m ? 1 : 0);
        }
      }
      c.wordHist = hist;
    }
    const out = new Map();
    for (const [w, h] of c.wordHist) if (h.reduce((a, b) => a + b, 0) >= minMiss) out.set(w, h);
    return out;
  }

  /** Words you miss most often: [[word, seen, missed]], worst first. */
  troubleWords(k = 40, minMiss = 2) {
    const out = [];
    for (const [w, h] of this._wordHistory(minMiss)) {
      if (h.length >= FIXED_RUN && !h.slice(-FIXED_RUN).some(Boolean)) continue;
      out.push([w, h.length, h.reduce((a, b) => a + b, 0)]);
    }
    const score = (r) => -(r[2] + 1) / (r[1] + 3);
    out.sort((a, b) => score(a) - score(b) || b[2] - a[2]);
    return out.slice(0, k);
  }

  /** Former trouble words you now type cleanly: [[word, missed]], most missed first. */
  fixedWords(k = 8, minMiss = 2) {
    const out = [];
    for (const [w, h] of this._wordHistory(minMiss)) {
      if (h.length >= FIXED_RUN && !h.slice(-FIXED_RUN).some(Boolean)) out.push([w, h.reduce((a, b) => a + b, 0)]);
    }
    out.sort((a, b) => b[1] - a[1]);
    return out.slice(0, k);
  }
}

/** The words of a finished test as stored: [[wordKey, missed?]] for words worth remembering. */
export function loggedWords(marks) {
  const out = [];
  for (const [w, m] of marks) {
    const k = wordKey(w);
    if (k) out.push([k, m ? 1 : 0]);
  }
  return out;
}
