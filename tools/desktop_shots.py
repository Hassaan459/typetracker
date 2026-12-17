"""Screenshot the desktop TypeTracker offscreen, for comparison with the web version.

    python tools/desktop_shots.py <scratch_dir> [--empty]

Never touches real data: APPDATA points at <scratch_dir>/appdata, and QSettings (which
would otherwise use the Windows registry) is redirected to an INI file in <scratch_dir>.
Writes PNGs to <scratch_dir>/shots/desktop-<theme>-<page>.png.
"""
import os
import random
import sys
from datetime import datetime, timedelta
from pathlib import Path

scratch = Path(sys.argv[1]).resolve()
empty = "--empty" in sys.argv
os.environ["QT_QPA_PLATFORM"] = "offscreen"
os.environ["APPDATA"] = str(scratch / "appdata")
(scratch / "appdata").mkdir(parents=True, exist_ok=True)
out = scratch / "shots"
out.mkdir(parents=True, exist_ok=True)

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))   # the project folder
from PySide6.QtCore import QSettings  # noqa: E402

ini = str(scratch / "settings.ini")


class ScratchSettings(QSettings):
    def __init__(self, *a, **k):
        super().__init__(ini, QSettings.IniFormat)


import typetracker as tt  # noqa: E402

tt.QSettings = ScratchSettings
from seed import seed_db  # noqa: E402  (tools/seed.py)

from PySide6.QtWidgets import QApplication  # noqa: E402

db_file = Path(os.environ["APPDATA"]) / "TypeTracker" / "tests.db"
if db_file.exists():
    db_file.unlink()
if not empty:
    seed_db(tt, 2026_12_17)

app = QApplication(sys.argv)
tt.load_bundled_fonts()
prefs = tt.Prefs()
prefs.design_v = tt.DESIGN_VERSION
prefs.mascot = False
prefs.name = "Sam"
prefs.save()
suffix = "-empty" if empty else ""

for theme in ("Graphite", "Sakura"):
    prefs.theme, prefs.accent = theme, tt.THEMES[theme]["accent"]
    prefs.save()
    tt.set_theme(prefs.theme, prefs.accent)
    tt.set_ui_font(prefs.ui_font)
    app.setStyleSheet(tt.build_style())
    w = tt.MainWindow(prefs)
    w.resize(1180, 860)
    w.show()
    w.mascot.set_enabled(False)
    for i, name in enumerate(["test", "history", "stats", "keyboard", "settings"]):
        w.tabs.setCurrentIndex(i)
        for _ in range(30):
            app.processEvents()
        w.grab().save(str(out / f"desktop-{theme.lower()}-{name}{suffix}.png"))
    if not empty:
        # a finished test on the results card: type with some mistakes, then end the clock
        w.tabs.setCurrentIndex(0)
        tp = w.test_page
        tp.set_mode(15)
        random.seed(7)
        t0 = tt.time.monotonic()
        tp.started, tp.t0 = True, t0 - 15
        for wi in range(24):
            word = tp.words[tp.idx]
            for j, ch in enumerate(word):
                tp.on_char("x" if (wi % 6 == 2 and j == 1) else ch)
            tp.on_space()
        for s in range(15):
            tp.key_secs[s] = random.randint(4, 7)
        tp.pace = [int((s + 1) * 9.5) for s in range(15)]
        tp.finish()
        tp.fx.clear()
        for _ in range(30):
            app.processEvents()
        w.grab().save(str(out / f"desktop-{theme.lower()}-results.png"))
        # mid-test typing view
        tp.reset()
        tp.area.setFocus()
        for wi in range(5):
            word = tp.words[tp.idx]
            for j, ch in enumerate(word):
                tp.on_char("z" if (wi == 1 and j == 0) else ch)
            tp.on_space()
        tp.on_char(tp.words[tp.idx][0])
        tp.clock.stop()
        for _ in range(60):
            app.processEvents()
            tt.time.sleep(0.01)
        w.grab().save(str(out / f"desktop-{theme.lower()}-typing.png"))
    w.close()
    w.deleteLater()
    app.processEvents()
print("saved to", out)
