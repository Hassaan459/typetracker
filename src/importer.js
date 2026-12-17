// Import from the desktop app (its SQLite tests.db, read in the browser with sql.js) and
// JSON export / import. Desktop tests get ids made from their timestamp and length, so
// importing the same database twice never creates duplicates.
import initSqlJs from "sql.js";
import wasmUrl from "sql.js/dist/sql-wasm.wasm?url";

/** "2026-12-17T09:30:05", 30 -> "desk-20261217093005-30" */
export const desktopId = (ts, mode) => `desk-${ts.replace(/[-:T]/g, "")}-${mode}`;

export async function readDesktopDb(file) {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  const db = new SQL.Database(new Uint8Array(await file.arrayBuffer()));
  const q = (sql) => {
    const res = db.exec(sql);
    return res.length ? res[0].values : [];
  };
  let tables;
  try {
    tables = new Set(q("SELECT name FROM sqlite_master WHERE type='table'").map((r) => r[0]));
  } catch {
    throw new Error("this is not a TypeTracker database");
  }
  if (!tables.has("tests")) throw new Error("this is not a TypeTracker database (no tests table)");
  const cols = new Set(q("PRAGMA table_info(tests)").map((r) => r[1]));
  const tests = new Map(), order = [];
  for (const [id, ts, mode, wpm, raw, acc, pace] of q(`SELECT id, ts, mode, wpm, raw, acc, ${cols.has("pace") ? "pace" : "NULL"} FROM tests ORDER BY id`)) {
    let p = null;
    try { p = pace ? JSON.parse(pace) : null; } catch { p = null; }
    const t = { id: desktopId(ts, mode), ts: ts.slice(0, 19), mode, wpm, raw, acc, pace: Array.isArray(p) ? p : null,
      keys: {}, words: [], practice: false, source: "desktop" };
    tests.set(id, t);
    order.push(t);
  }
  if (tables.has("key_stats")) {
    for (const [tid, ch, hits, misses, latSum, latN] of q("SELECT test_id, ch, hits, misses, lat_sum, lat_n FROM key_stats")) {
      const t = tests.get(tid);
      if (!t) continue;
      const o = (t.keys[ch] ||= [0, 0, 0, 0]);
      o[0] += hits; o[1] += misses; o[2] += latSum; o[3] += latN;
    }
  }
  // Word log. Practice drills have no test: group each run of them into one practice
  // record placed just after the test before it, so "fixed" words keep their order.
  const drills = [];
  if (tables.has("word_log")) {
    let lastTs = null, cur = null;
    const byId = [...tests.entries()];
    for (const [rowid, tid, word, miss] of q("SELECT rowid, test_id, word, miss FROM word_log ORDER BY rowid")) {
      if (tid !== null && tests.has(tid)) {
        tests.get(tid).words.push([word, miss ? 1 : 0]);
        lastTs = tests.get(tid).ts;
        cur = null;
      } else if (tid === null) {
        if (!cur) {
          const base = lastTs || (byId.length ? byId[0][1].ts : "2000-01-01T00:00:00");
          cur = { id: `desk-drill-${rowid}`, ts: `${base.slice(0, 17)}${String(Math.min(59, +base.slice(17, 19) + 1)).padStart(2, "0")}`,
            mode: 0, wpm: 0, raw: 0, acc: 0, pace: null, keys: {}, words: [], practice: true, source: "desktop" };
          drills.push(cur);
        }
        cur.words.push([word, miss ? 1 : 0]);
      }
    }
  }
  db.close();
  return [...order, ...drills];
}

const num = (v) => (Number.isFinite(+v) ? +v : 0);

export async function readJson(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { throw new Error("this is not a JSON file"); }
  const list = Array.isArray(data) ? data : data.tests;
  if (!Array.isArray(list)) throw new Error("no tests found in this file");
  return list.filter((t) => t && typeof t.ts === "string").map((t) => ({
    id: String(t.id || desktopId(t.ts, t.mode)), ts: t.ts.slice(0, 19), mode: num(t.mode), wpm: num(t.wpm),
    raw: num(t.raw), acc: num(t.acc), pace: Array.isArray(t.pace) ? t.pace.map(num) : null,
    keys: t.keys && typeof t.keys === "object" ? Object.fromEntries(Object.entries(t.keys)
      .filter(([, v]) => Array.isArray(v) && v.length === 4).map(([k, v]) => [k, v.map(num)])) : {},
    words: Array.isArray(t.words) ? t.words.filter((w) => Array.isArray(w)).map(([w, m]) => [String(w), m ? 1 : 0]) : [],
    practice: !!t.practice, source: t.source || "json",
  }));
}

export function exportJson(store) {
  const tests = [...store.tests.values()].sort((a, b) => (a.ts < b.ts ? -1 : 1));
  return new Blob([JSON.stringify({ app: "TypeTracker", version: 1, exported: new Date().toISOString(), tests }, null, 1)],
    { type: "application/json" });
}
