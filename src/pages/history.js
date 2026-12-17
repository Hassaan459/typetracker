// Port of class HistoryPage + HistoryDelegate: the history like a printout on the paper.
// Dates once per day, the length as a small keycap, speed as a number plus a short LED
// meter in the level colour, the level as a lit LED. Rows light up on hover; columns
// shrink from their ideal to their smallest width as the window narrows.
import { C, levelFor, parseTs, strftime, todayIso, dayDiff, mix } from "../core.js";
import { h, key, LcdStrip, confirmDialog } from "../ui.js";

const HEADERS = ["Date", "Time", "Length", "WPM", "Raw", "Accuracy", "Level"];
const NUMERIC = new Set([4, 5]);
// column widths: [ideal, smallest] for Time, Length, Raw, Accuracy, Level
const FIXED = { 1: [88, 78], 2: [92, 80], 4: [86, 66], 5: [108, 88], 6: [164, 122] };
const WPM_MIN = 150;
const CHUNK = 150;          // rows added to the page at a time (more as you scroll)

export class HistoryPage {
  constructor(app) {
    this.app = app;
    this.lcd = new LcdStrip([["tests", "tests"], ["best", "best wpm"], ["avg", "average wpm"],
      ["acc", "average accuracy"], ["last", "last test"]], { value: 26, caption: 11, pad: [18, 8] });
    this.delBtn = key("Delete selected test", "danger", () => this.deleteSelected());
    this.header = h("div.hrow.hhead", HEADERS.map((t, c) => h(`div.hc.c${c}${NUMERIC.has(c) ? ".num" : ""}`, t)));
    this.body = h("div.hbody");
    this.empty = h("div.chartempty", "No tests yet. Every test you finish is listed here.");
    this.table = h("div.history", { role: "table", "aria-label": "Test history" }, this.header, this.body, this.empty);
    this.el = h("section.page.historypage", { "data-page": "history" },
      h("div.pagein",
        h("div.headrow", h("h1.pagetitle", "Test history"), h("div.grow"), this.delBtn),
        this.lcd.el, this.table));
    this.selected = null;
    this.rows = [];
    new ResizeObserver(() => this.fitColumns()).observe(this.table);
    this.body.addEventListener("click", (e) => {
      const r = e.target.closest(".hrow");
      if (!r) return;
      this.select(r.dataset.id);
    });
    this.body.addEventListener("scroll", () => this.maybeMore(), { passive: true });
  }

  onShow() {
    this.fitColumns();
  }

  select(id) {
    this.selected = id;
    for (const r of this.body.children) r.classList.toggle("sel", r.dataset.id === id);
  }

  /** _fit_columns: ideal widths when there is room, shrinking to the minimum, the
   *  WPM column (number + meter) takes the rest; no meter when it gets too narrow. */
  fitColumns() {
    const W = this.table.clientWidth;
    if (!W) return;
    const avail = W - this.dateW;
    const ideal = Object.values(FIXED).reduce((s, [i]) => s + i, 0);
    const least = Object.values(FIXED).reduce((s, [, m]) => s + m, 0);
    const spare = avail - WPM_MIN - 100;
    const t = spare >= ideal ? 1 : Math.max(0, (spare - least) / (ideal - least));
    const w = {};
    for (const [c, [i, m]] of Object.entries(FIXED)) w[c] = Math.floor(m + (i - m) * t);
    const wpmW = avail - Object.values(w).reduce((s, x) => s + x, 0);
    const cols = [this.dateW, w[1], w[2], Math.max(60, wpmW), w[4], w[5], w[6]].map((x) => `${x}px`).join(" ");
    this.table.style.setProperty("--cols", cols);
    this.table.classList.toggle("nometer", wpmW < WPM_MIN + 60);
  }

  refresh() {
    const rows = [...this.app.store.all()].reverse();
    this.rows = rows;
    const n = rows.length, dash = "–";
    this.lcd.set("tests", String(n));
    this.lcd.set("best", n ? Math.max(...rows.map((r) => r.wpm)).toFixed(1) : dash);
    this.lcd.set("avg", n ? (rows.reduce((s, r) => s + r.wpm, 0) / n).toFixed(1) : dash);
    this.lcd.set("acc", n ? `${(rows.reduce((s, r) => s + r.acc, 0) / n).toFixed(1)}%` : dash);
    if (n) {
      const ago = dayDiff(rows[0].ts.slice(0, 10), todayIso());
      this.lcd.set("last", ago === 0 ? "today" : ago === 1 ? "yesterday" : `${ago} days ago`);
    } else this.lcd.set("last", dash);
    this.empty.hidden = n > 0;
    this.delBtn.disabled = n === 0;
    this.topWpm = Math.max(120, Math.ceil(Math.max(0, ...rows.map((r) => r.wpm)) / 20) * 20);
    this.best = {};
    for (const r of rows) this.best[r.mode] = Math.max(this.best[r.mode] || 0, r.wpm);
    const year = new Date().getFullYear();
    this.dayFmt = (d) => strftime(d, d.getFullYear() === year ? "%a %d %b" : "%a %d %b %Y");
    // the date column fits the longest date (bold 14 px) + padding
    const m = document.createElement("canvas").getContext("2d");
    m.font = `700 14px ${getComputedStyle(document.documentElement).getPropertyValue("--ui-font")}`;
    const days = new Set(rows.map((r) => this.dayFmt(parseTs(r.ts))));
    this.dateW = Math.round(Math.max(60, ...[...days].map((d) => m.measureText(d).width))) + 34;
    if (this.selected && !rows.some((r) => r.id === this.selected)) this.selected = null;
    this.body.replaceChildren();
    this.shown = 0;
    this.prevDay = null;
    this.more(CHUNK);
    this.fitColumns();
  }

  maybeMore() {
    if (this.el.hidden || this.shown >= this.rows.length) return;
    const b = this.body;
    if (b.scrollTop + b.clientHeight > b.scrollHeight - 600) this.more(CHUNK);
  }

  more(k) {
    const frag = document.createDocumentFragment();
    const end = Math.min(this.rows.length, this.shown + k);
    for (let i = this.shown; i < end; i++) frag.append(this.row(this.rows[i], i));
    this.shown = end;
    this.body.append(frag);
  }

  row(r, i) {
    const dt = parseTs(r.ts);
    const day = r.ts.slice(0, 10);
    const dayStart = day !== this.prevDay;
    this.prevDay = day;
    const [, label, colour] = levelFor(r.wpm);
    const pb = r.wpm >= (this.best[r.mode] || 0);
    const segs = 20;
    const lit = Math.ceil(segs * Math.min(1, r.wpm / Math.max(1, this.topWpm)));
    const meter = h("span.meter");
    meter.style.setProperty("--lc", colour);
    for (let s = 0; s < segs; s++) meter.append(h(`i${s < lit ? ".on" : ""}`));
    const el = h(`div.hrow${dayStart && i > 0 ? ".daystart" : ""}${r.id === this.selected ? ".sel" : ""}`,
      { role: "row", "data-id": r.id },
      h("div.hc.c0.day", dayStart ? this.dayFmt(dt) : ""),
      h("div.hc.c1.time", strftime(dt, "%H:%M")),
      h("div.hc.c2", h("span.lencap", `${r.mode}s`)),
      h("div.hc.c3.wpm", h("span.wpmnum", r.wpm.toFixed(1)),
        h("span.besttag", { style: { visibility: pb ? "" : "hidden" }, title: pb ? `Your best ${r.mode}s test` : null }, "best"),
        meter),
      h("div.hc.c4.num.raw", r.raw.toFixed(1)),
      h("div.hc.c5.num.acc", `${r.acc.toFixed(1)}%`),
      h("div.hc.c6.level", h("span.led", { style: { background: colour, borderColor: mix(C.PANEL, C.TEXT, 0.25) } }), label));
    return el;
  }

  async deleteSelected() {
    const id = this.selected;
    if (!id) return;
    if (await confirmDialog("Delete this test?",
      "This test and its keyboard stats will be removed. This can't be undone.", "Delete")) {
      this.selected = null;
      await this.app.store.delete(id);
      this.app.cloud.kick();
    }
  }
}
