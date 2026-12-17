// Firebase sign-in and Firestore sync, built to keep reads low (Spark plan: 50k/day).
//
//   users/{uid}/tests/{testId}  one document per test: its stats, pace, key stats and words
//   users/{uid}/meta/summary    totals, bests, streaks, per-key aggregates, wipe marker
//   users/{uid}/meta/prefs      settings, so another browser gets the same look
//
// Everything lives in IndexedDB first (store.js). Writes go to an outbox and are sent in
// batches when online; reads only fetch tests whose updatedAt is newer than the last sync
// (one query + the summary per sync, so a normal day is a few dozen reads). Deletions
// are tombstones (deleted: true) so other devices see them in that same query; "delete
// all" deletes the documents and stamps wipedAt on the summary.
import { initializeApp } from "firebase/app";
import {
  getAuth, connectAuthEmulator, onAuthStateChanged, GoogleAuthProvider, GithubAuthProvider, signInWithPopup, signOut,
  sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink,
} from "firebase/auth";
import {
  initializeFirestore, memoryLocalCache, connectFirestoreEmulator, doc, getDoc, setDoc, collection, query,
  where, orderBy, getDocs, writeBatch, serverTimestamp, Timestamp,
} from "firebase/firestore";
import { firebaseConfig, useEmulators, cloudEnabled } from "./firebase-config.js";
import { streakInfo } from "./core.js";
import { Store } from "./store.js";
import { SYNCED } from "./prefs.js";

const BATCH = 400;                    // Firestore allows 500 writes per batch
const PULL_EVERY = 5 * 60 * 1000;     // re-check the cloud on focus at most every 5 min
const EMAIL_KEY = "typetracker.emailForSignIn";

// Firestore field names: encode key characters (".", "`", " " ...) as code points
const encKey = (ch) => `c${ch.codePointAt(0)}`;
const decKey = (k) => String.fromCodePoint(+k.slice(1));
const encKeys = (keys) => Object.fromEntries(Object.entries(keys || {}).map(([k, v]) => [encKey(k), v]));
const decKeys = (keys) => Object.fromEntries(Object.entries(keys || {}).map(([k, v]) => [decKey(k), v]));

export function toDoc(t) {
  return {
    ts: t.ts, mode: t.mode, wpm: t.wpm, raw: t.raw, acc: t.acc, pace: t.pace || null,
    keys: encKeys(t.keys), words: (t.words || []).map((w) => w[0]), missed: (t.words || []).map((w) => (w[1] ? 1 : 0)),
    practice: !!t.practice, source: t.source || "web", updatedAt: serverTimestamp(),
  };
}

export function fromDoc(id, d) {
  return {
    id, ts: d.ts, mode: d.mode, wpm: d.wpm, raw: d.raw, acc: d.acc, pace: d.pace || null, keys: decKeys(d.keys),
    words: (d.words || []).map((w, i) => [w, d.missed?.[i] ? 1 : 0]), practice: !!d.practice, source: d.source || "web",
  };
}

/** The summary document: totals, bests, streaks and per-key aggregates. */
export function summaryOf(store) {
  const all = store.all();
  const n = all.length;
  const bestByMode = {};
  for (const t of all) bestByMode[t.mode] = Math.max(bestByMode[t.mode] || 0, t.wpm);
  const [streak, longest] = streakInfo(all);
  const keys = {};
  for (const [ch, h, m, ls, ln] of store.keyTotals()) keys[encKey(ch)] = [h, m, ls, ln];
  return {
    tests: n, bestWpm: n ? Math.max(...all.map((t) => t.wpm)) : 0,
    avgWpm: n ? all.reduce((s, t) => s + t.wpm, 0) / n : 0, avgAcc: n ? all.reduce((s, t) => s + t.acc, 0) / n : 0,
    bestByMode: Object.fromEntries(Object.entries(bestByMode).map(([k, v]) => [`m${k}`, v])),
    streak, longestStreak: longest, lastTs: n ? all[n - 1].ts : null, keys, updatedAt: serverTimestamp(),
  };
}

export class Cloud {
  constructor(app) {
    this.app = app;
    this.user = null;
    this.store = null;
    this.listeners = new Set();
    this.online = navigator.onLine;
    this.pending = 0;
    this.lastSync = 0;
    this.error = "";
    this.busy = null;
    this.lastPull = 0;
  }

  // ------------------------------------------------------------ status
  status() {
    return { mode: cloudEnabled ? "on" : "off", user: this.user, online: this.online, pending: this.pending,
      lastSync: this.lastSync, error: this.error, pendingLink: this.finishingLink };
  }

  onStatus(fn) {
    this.listeners.add(fn);
  }

  _emit() {
    for (const fn of this.listeners) fn(this.status());
  }

  explain(e) {
    const code = e?.code || "";
    return ({
      "auth/invalid-email": "That email address doesn't look right.",
      "auth/missing-email": "Type your email address first.",
      "auth/account-exists-with-different-credential": "That email already signs in another way (Google, GitHub or an email link). Use that one.",
      "auth/popup-closed-by-user": "The sign-in window was closed before finishing.",
      "auth/popup-blocked": "The browser blocked the sign-in window. Allow pop-ups for this site and try again.",
      "auth/network-request-failed": "No connection. Try again when you're online.",
      "auth/invalid-action-code": "That sign-in link has expired or was already used. Ask for a new one.",
      "auth/operation-not-allowed": "This sign-in method isn't switched on in the Firebase console yet.",
      "auth/unauthorized-domain": "This web address isn't in the Firebase project's authorised domains yet.",
    })[code] || e?.message || String(e);
  }

  // ------------------------------------------------------------ start
  /** Returns the local namespace to open: the signed-in uid, or "guest". */
  async init() {
    if (!cloudEnabled) return "guest";
    this.fb = initializeApp(useEmulators ? { ...firebaseConfig, apiKey: "demo-key", projectId: "demo-typetracker" } : firebaseConfig);
    this.auth = getAuth(this.fb);
    this.db = initializeFirestore(this.fb, { localCache: memoryLocalCache() });
    if (useEmulators) {
      connectAuthEmulator(this.auth, "http://127.0.0.1:9099", { disableWarnings: true });
      connectFirestoreEmulator(this.db, "127.0.0.1", 8080);
    }
    // finish an email-link sign-in (the user clicked the link in their email)
    if (isSignInWithEmailLink(this.auth, location.href)) {
      this.finishingLink = true;
      let email = localStorage.getItem(EMAIL_KEY);
      if (!email) email = window.prompt("To finish signing in, type the email address the link was sent to:") || "";
      try {
        await signInWithEmailLink(this.auth, email, location.href);
        localStorage.removeItem(EMAIL_KEY);
        this.adoptOnAttach = true;      // the app isn't running yet: move guest tests in attach()
      } catch (e) {
        this.error = this.explain(e);
      }
      this.finishingLink = false;
      history.replaceState(null, "", location.pathname);
    }
    this.user = await new Promise((res) => {
      const off = onAuthStateChanged(this.auth, (u) => { off(); res(u); });
    });
    onAuthStateChanged(this.auth, (u) => this._authChanged(u));
    window.addEventListener("online", () => { this.online = true; this._emit(); this.syncNow(); });
    window.addEventListener("offline", () => { this.online = false; this._emit(); });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && Date.now() - this.lastPull > PULL_EVERY) this.syncNow();
    });
    return this.user ? this.user.uid : "guest";
  }

  async attach(store) {
    this.store = store;
    this.lastSync = (await store.getMeta("lastSyncMs", 0)) || 0;
    await this._countPending();
    if (this.user && this.adoptOnAttach) {
      this.adoptOnAttach = false;
      await this._adoptGuest(store);
    }
    if (this.user) {
      await this._pullPrefs();
      this.syncNow();
    }
    this._emit();
  }

  async _authChanged(u) {
    const was = this.user?.uid || null, now = u?.uid || null;
    this.user = u;
    if (was === now) { this._emit(); return; }
    if (now) {
      const store = await this.app.switchStore(now);
      await this._adoptGuest(store);
    } else {
      await this.app.switchStore("guest");
    }
    this._emit();
  }

  /** Tests made while signed out move into the account. */
  async _adoptGuest(store) {
    const guest = await new Store("guest").open();
    const mine = [...guest.tests.values()];
    if (mine.length) {
      await store.upsertMany(mine.filter((t) => !store.tests.has(t.id)), { queue: true });
      await guest.clear({ queue: false });
    }
    guest.close();
    if (mine.length) this.kick();
  }

  // ------------------------------------------------------------ sign in / out
  async signInGoogle() {
    await signInWithPopup(this.auth, new GoogleAuthProvider());
  }

  async signInGithub() {
    await signInWithPopup(this.auth, new GithubAuthProvider());
  }

  async sendEmailLink(email) {
    if (!email) throw Object.assign(new Error(""), { code: "auth/missing-email" });
    await sendSignInLinkToEmail(this.auth, email, { url: location.origin + location.pathname, handleCodeInApp: true });
    localStorage.setItem(EMAIL_KEY, email);
  }

  async signOut() {
    await signOut(this.auth);
  }

  // ------------------------------------------------------------ syncing
  /** Send what's waiting (cheap: writes only). Called after every save. */
  kick() {
    this._countPending().then(() => this._emit());
    if (this.user && this.online) this._run(() => this._flush());
  }

  /** Send what's waiting, then fetch what changed elsewhere. */
  syncNow() {
    if (!this.user || !this.online || !this.store) return Promise.resolve();
    return this._run(async () => {
      await this._flush();
      await this._pull();
    });
  }

  async _run(fn) {
    if (this.busy) {                  // one sync at a time; queue one more run after it
      this.again = fn;
      return this.busy;
    }
    this.busy = (async () => {
      try {
        await fn();
        this.error = "";
      } catch (e) {
        console.warn("sync:", e);
        this.error = e?.code === "unavailable" ? "" : `Sync problem: ${e?.message || e}`;
      }
    })();
    await this.busy;
    this.busy = null;
    await this._countPending();
    this._emit();
    if (this.again) {
      const next = this.again;
      this.again = null;
      await this._run(next);
    }
  }

  async _countPending() {
    if (!this.store) return;
    this.pending = (await this.store.outbox()).length;
  }

  _col() {
    return collection(this.db, "users", this.user.uid, "tests");
  }

  _meta(name) {
    return doc(this.db, "users", this.user.uid, "meta", name);
  }

  async _flush() {
    const store = this.store;
    const uid = this.user?.uid;
    if (!uid || store.ns !== uid) return;
    let items = await store.outbox();
    if (!items.length) return;
    let wrote = false;
    while (items.length) {
      const chunk = [];
      let ops = 0;
      for (const it of items) {
        const n = it.op.op === "wipe" ? (it.op.ids?.length || 0) + 1 : 1;
        if (ops && ops + n > BATCH) break;
        chunk.push(it);
        ops += n;
      }
      // a wipe bigger than one batch goes out in several batches
      const big = chunk.length === 1 && chunk[0].op.op === "wipe" && ops > BATCH;
      if (big) {
        const ids = chunk[0].op.ids;
        for (let i = 0; i < ids.length; i += BATCH) {
          const b = writeBatch(this.db);
          for (const id of ids.slice(i, i + BATCH)) b.delete(doc(this._col(), id));
          await b.commit();
        }
        await setDoc(this._meta("summary"), { wipedAt: serverTimestamp() }, { merge: true });
      } else {
        const b = writeBatch(this.db);
        for (const { op } of chunk) {
          if (op.op === "set") {
            const t = store.get(op.id);
            if (t) b.set(doc(this._col(), op.id), toDoc(t));
          } else if (op.op === "delete") {
            b.set(doc(this._col(), op.id), { deleted: true, updatedAt: serverTimestamp() });
          } else if (op.op === "wipe") {
            for (const id of op.ids || []) b.delete(doc(this._col(), id));
            b.set(this._meta("summary"), { wipedAt: serverTimestamp() }, { merge: true });
          }
        }
        await b.commit();
      }
      if (chunk.some((c) => c.op.op === "wipe")) {
        // remember our own wipe so the next pull doesn't clear us again
        const s = await getDoc(this._meta("summary"));
        const w = s.data()?.wipedAt;
        if (w) await store.setMeta("lastWipe", w.toMillis());
      }
      await store.dropOutbox(chunk.map((c) => c.key));
      wrote = true;
      items = await store.outbox();
      this.pending = items.length;
      this._emit();
    }
    if (wrote) await setDoc(this._meta("summary"), summaryOf(store), { merge: true });
  }

  async _pull() {
    const store = this.store;
    const uid = this.user?.uid;
    if (!uid || store.ns !== uid) return;
    const sum = await getDoc(this._meta("summary"));
    const wipedAt = sum.data()?.wipedAt || null;
    const lastWipe = (await store.getMeta("lastWipe", 0)) || 0;
    if (wipedAt && wipedAt.toMillis() > lastWipe) {          // "delete all" on another device
      await store.clear({ queue: false });
      await store.setMeta("lastWipe", wipedAt.toMillis());
      await store.setMeta("lastSync", null);
    }
    const last = await store.getMeta("lastSync", null);
    const since = last ? new Timestamp(last[0], last[1]) : new Timestamp(0, 0);
    const snap = await getDocs(query(this._col(), where("updatedAt", ">", since), orderBy("updatedAt")));
    const add = [], del = [];
    let newest = since;
    for (const d of snap.docs) {
      const data = d.data();
      const up = data.updatedAt;
      if (up && up.toMillis() > newest.toMillis() || (up && up.toMillis() === newest.toMillis() && up.nanoseconds > newest.nanoseconds)) newest = up;
      if (wipedAt && up && up.toMillis() <= wipedAt.toMillis()) continue;
      if (data.deleted) del.push(d.id);
      else add.push(fromDoc(d.id, data));
    }
    if (del.length) await store.removeLocal(del.filter((id) => store.tests.has(id)));
    if (add.length) await store.upsertMany(add);
    await store.setMeta("lastSync", [newest.seconds, newest.nanoseconds]);
    this.lastPull = Date.now();
    this.lastSync = Date.now();
    await store.setMeta("lastSyncMs", this.lastSync);
  }

  // ------------------------------------------------------------ prefs
  async _pullPrefs() {
    try {
      const s = await getDoc(this._meta("prefs"));
      if (s.exists() && this.app.prefs.merge(s.data())) {
        this.app.applyTheme?.();
        this.app.pages?.test?.updateOptionState();
      }
    } catch (e) {
      console.warn("prefs:", e);
    }
  }

  pushPrefs() {
    if (!this.user) return;
    clearTimeout(this._prefsT);
    this._prefsT = setTimeout(() => {
      const p = this.app.prefs, o = { updated: p.updated };
      for (const k of SYNCED) o[k] = p[k];
      setDoc(this._meta("prefs"), o).catch((e) => console.warn("prefs:", e));
    }, 2000);
  }

  // ------------------------------------------------------------ bulk
  /** Desktop / JSON import: only tests we don't have yet are saved and queued. */
  async importTests(tests, progress) {
    const store = this.store;
    const fresh = tests.filter((t) => !store.tests.has(t.id));
    for (let i = 0; i < fresh.length; i += 200) {
      await store.upsertMany(fresh.slice(i, i + 200), { queue: true, emit: false });
      progress?.(Math.min(fresh.length, i + 200), fresh.length);
    }
    store._dirty(true);
    this.kick();
    return { total: tests.length, added: fresh.length, queued: !this.user || !this.online };
  }

  /** Delete every test, here and in the cloud. */
  async wipe() {
    await this.store.clear({ queue: true });
    this.kick();
  }
}

