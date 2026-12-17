"""Convert a desktop tests.db into the web app's JSON export format (for seeding screenshots/tests).
    python -I tools/db_to_json.py <tests.db> <out.json>
"""
import json, sqlite3, sys
con = sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True)
tests = {}
for tid, ts, mode, wpm, raw, acc, pace in con.execute("SELECT id, ts, mode, wpm, raw, acc, pace FROM tests"):
    tests[tid] = dict(id=f"desk-{ts.replace('-', '').replace(':', '')}-{mode}", ts=ts, mode=mode, wpm=wpm, raw=raw,
                      acc=acc, pace=json.loads(pace) if pace else None, keys={}, words=[], practice=False,
                      source="desktop")
for tid, ch, h, m, ls, ln in con.execute("SELECT test_id, ch, hits, misses, lat_sum, lat_n FROM key_stats"):
    if tid in tests:
        tests[tid]["keys"][ch] = [h, m, ls, ln]
for tid, w, m in con.execute("SELECT test_id, word, miss FROM word_log ORDER BY rowid"):
    if tid in tests:
        tests[tid]["words"].append([w, m])
json.dump({"app": "TypeTracker", "version": 1, "tests": list(tests.values())}, open(sys.argv[2], "w"))
print(len(tests), "tests")
