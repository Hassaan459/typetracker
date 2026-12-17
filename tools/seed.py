"""Fill a desktop TypeTracker database (the scratch one) with believable sample tests.

Used by desktop_shots.py and to make a sample tests.db for the web import test:
    python tools/seed.py <scratch_dir>      -> <scratch_dir>/appdata/TypeTracker/tests.db
"""
import random
from datetime import datetime, timedelta


def seed_db(tt, seed=1):
    rnd = random.Random(seed)
    db = tt.Database()
    now = datetime.now().replace(second=0, microsecond=0)
    letters = "etaoinshrdlcumwfgypbvkjxqz"
    words = tt._UNIQUE
    base = 46.0
    for day in range(13, -1, -1):
        if day in (9, 5):           # two days off: the streak restarts
            continue
        n = rnd.randint(1, 5)
        for k in range(n):
            ts = (now - timedelta(days=day)).replace(hour=9 + k * 2, minute=rnd.randint(0, 59))
            if ts > now:
                ts = now - timedelta(minutes=10 * (n - k))
            mode = rnd.choice([15, 30, 30, 60])
            wpm = round(max(18.0, base + (13 - day) * 1.2 + rnd.gauss(0, 6)), 1)
            acc = round(min(100.0, max(82.0, rnd.gauss(94.5, 3))), 1)
            raw = round(wpm / (acc / 100) + rnd.uniform(0, 3), 1)
            per = wpm * 5 / 60
            pace, tot = [], 0.0
            for s in range(mode):
                tot += per * rnd.uniform(0.75, 1.25)
                pace.append(int(tot))
            tid = db.add(mode, wpm, raw, acc, ts=ts.isoformat(timespec="seconds"), pace=pace)
            stats = {}
            for i, ch in enumerate(letters + "0123456789,.?"):
                hits = rnd.randint(2, 30) if i < 20 else rnd.randint(0, 6)
                miss_rate = 0.02 + (0.12 if ch in "qzxbv" else 0.0) + rnd.uniform(0, 0.04)
                misses = int(hits * miss_rate + rnd.random())
                lat = rnd.uniform(150, 260) + (70 if ch in "qzxjpy" else 0)
                stats[ch] = [hits, misses, lat * hits, hits]
            stats[" "] = [rnd.randint(20, 60), rnd.randint(0, 3), 160.0 * 30, 30]
            db.add_keys(tid, stats)
            log = []
            for w in rnd.sample(words, 25):
                log.append((w, 1 if (w in ("through", "quality", "general", "against", "people")
                                      and rnd.random() < 0.7) else 0))
            db.add_words(tid, log)
    db.con.close()


if __name__ == "__main__":
    import os
    import sys
    from pathlib import Path
    scratch = Path(sys.argv[1]).resolve()
    os.environ["APPDATA"] = str(scratch / "appdata")
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
    import typetracker as tt
    f = Path(os.environ["APPDATA"]) / "TypeTracker" / "tests.db"
    if f.exists():
        f.unlink()
    seed_db(tt, 2026_12_17)
    print(f)
