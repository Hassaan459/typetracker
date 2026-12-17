// Port of class StatsPage: the level display, the LCD instrument panel and the charts.
import { MODES, levelFor, nextLevel, streakInfo, todayIso, strftime, dayToDate, plural } from "../core.js";
import { h, Combo, LcdPanel } from "../ui.js";
import { LevelDisplay } from "../widgets.js";
import { DayChart, LifeChart } from "../charts.js";

export class StatsPage {
  constructor(app) {
    this.app = app;
    this.hero = new LevelDisplay();
    this.panel = new LcdPanel([
      [["best", "best ever"], ["avg", "overall average"], ["today", "today's average"], ["goal", "today's goal"]],
      [["streak", "current streak"], ["longest", "longest streak"], ["acc", "average accuracy"], ["tests", "tests taken"]],
      MODES.map((m) => [`m${m}`, `best \u00b7 ${m} seconds`]),
    ], MODES.map((m) => `m${m}`));
    this.dayCombo = new Combo(() => this.drawDay(), "daycombo");
    this.dayInfo = h("div.cardtitle.info");
    this.day = new DayChart();
    this.dayEmpty = h("div.chartempty", "No tests yet. Your day's tests appear here.");
    this.lifeInfo = h("div.cardtitle.info");
    this.life = new LifeChart();
    this.lifeEmpty = h("div.chartempty", "No tests yet. Your daily averages appear here.");
    const chartCard = h("div.card.chartcard",
      h("div.chartcol", h("div.charthead", h("div.paneltitle", "One day"), h("div.grow"), this.dayCombo.el), this.dayInfo,
        h("div.chartwrap", this.day.el, this.dayEmpty)),
      h("div.vrule"),
      h("div.chartcol", h("div.charthead", h("div.paneltitle", "All time, by day")), this.lifeInfo,
        h("div.chartwrap", this.life.el, this.lifeEmpty)));
    this.el = h("section.page.statspage", { "data-page": "stats" },
      h("div.pagein", h("h1.pagetitle", "Stats"), this.hero.el, this.panel.el, chartCard));
    this.rows = [];
  }

  onShow() {
    this.hero.paint(); this.day.paint(); this.life.paint();
  }

  refresh() {
    const rows = this.app.store.all();
    this.rows = rows;
    const wpms = rows.map((r) => r.wpm);
    const today = todayIso();
    const todayW = rows.filter((r) => r.ts.startsWith(today)).map((r) => r.wpm);
    const last10 = wpms.slice(-10);
    const [cur, longest] = streakInfo(rows);
    const avg = (v) => (v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : "-");
    const P = this.panel;
    P.set("avg", avg(wpms));
    P.set("today", avg(todayW));
    P.set("best", wpms.length ? Math.max(...wpms).toFixed(1) : "\u2013");
    P.set("acc", rows.length ? `${(rows.reduce((s, r) => s + r.acc, 0) / rows.length).toFixed(1)}%` : "\u2013");
    P.set("tests", String(wpms.length));
    P.set("streak", plural(cur, "day"));
    P.set("longest", plural(longest, "day"));
    P.set("goal", `${todayW.length} of ${this.app.prefs.goal}`);
    for (const m of MODES) {
      const mw = rows.filter((r) => r.mode === m).map((r) => r.wpm);
      if (mw.length) P.set(`m${m}`, Math.max(...mw).toFixed(1), `avg ${avg(mw)} \u00b7 ${plural(mw.length, "test")}`);
      else P.set(`m${m}`, "\u2013", "no tests yet");
    }
    if (last10.length) {
      const curAvg = last10.reduce((a, b) => a + b, 0) / last10.length;
      const [, label] = levelFor(curAvg);
      const nxt = nextLevel(curAvg);
      this.hero.set(curAvg, label, nxt ? `${(nxt[0] - curAvg).toFixed(1)} wpm to ${nxt[1]}` : "top level reached");
    } else this.hero.set(null, "", "take a test to get your level");

    const days = [...new Set(rows.map((r) => r.ts.slice(0, 10)))].sort().reverse();
    this.dayCombo.setItems(days.map((d) => [d === today ? `Today, ${strftime(dayToDate(d), "%d %b")}`
      : strftime(dayToDate(d), "%d %b %Y, %a"), d]), this.dayCombo.value);
    this.drawDay();
    this.drawLife();
  }

  drawDay() {
    const key = this.dayCombo.value;
    const dr = key ? this.rows.filter((r) => r.ts.slice(0, 10) === key) : [];
    if (dr.length) {
      const w = dr.map((r) => r.wpm);
      const mean = w.reduce((a, b) => a + b, 0) / w.length;
      this.dayInfo.textContent = `${plural(w.length, "test")}   \u2022   average ${mean.toFixed(1)}   \u2022   best ${Math.max(...w).toFixed(1)}`;
    } else this.dayInfo.textContent = "No tests yet";
    this.dayEmpty.hidden = dr.length > 0;
    this.day.set(dr);
  }

  drawLife() {
    const rows = this.rows;
    if (rows.length) {
      const by = new Map();
      for (const r of rows) {
        const d = r.ts.slice(0, 10);
        by.set(d, [...(by.get(d) || []), r.wpm]);
      }
      const avgs = [...by.values()].map((v) => v.reduce((a, b) => a + b, 0) / v.length);
      this.lifeInfo.textContent = `${plural(avgs.length, "day")} tracked   \u2022   best day average ${Math.max(...avgs).toFixed(1)}`;
    } else this.lifeInfo.textContent = "No tests yet";
    this.lifeEmpty.hidden = rows.length > 0;
    this.life.set(rows);
  }
}
