// The Stats charts (draw_day / draw_life, drawn by QtCharts on the desktop) and the
// keyboard TrendChart, painted on canvas to match: flat paper, LCD-font axis labels,
// graph-paper minor lines, an ink line with dots, an LCD tooltip on hover.
import { C, mix, niceMax, parseTs, strftime, dayToDate, plural } from "./core.js";
import { fitCanvas, lcdFont, uiFont, textIn, line, dot, onResize } from "./draw.js";
import { ChartTip } from "./ui.js";

/** _nice_y: 0..a round number, with ticks on round steps. */
function niceY(hi) {
  return niceMax(Math.max(hi * 1.12, 20));
}

const H = (v) => Math.round(v) + 0.5;     // crisp 1px lines

/** Value-axis grid with graph-paper minor lines (3 between ticks) and LCD labels. */
function yAxis(ctx, plot, top, step, { labels = true, minor = true } = {}) {
  const grid = mix(C.PANEL, C.TEXT, 0.10), minorC = mix(C.PANEL, C.TEXT, 0.045);
  const y = (v) => plot.y + plot.h - (v / top) * plot.h;
  ctx.lineWidth = 1;
  if (minor) {
    ctx.strokeStyle = minorC;
    for (let v = 0; v < top; v += step) for (let k = 1; k <= 3; k++) line(ctx, plot.x, H(y(v + (step * k) / 4)), plot.x + plot.w, H(y(v + (step * k) / 4)));
  }
  ctx.strokeStyle = grid;
  for (let v = 0; v <= top + 1e-9; v += step) line(ctx, plot.x, H(y(v)), plot.x + plot.w, H(y(v)));
  line(ctx, H(plot.x), plot.y, H(plot.x), plot.y + plot.h);
  if (labels) {
    ctx.font = lcdFont(13);
    ctx.fillStyle = C.LIGHT;
    for (let v = 0; v <= top + 1e-9; v += step) textIn(ctx, String(Math.round(v)), 0, y(v) - 9, plot.x - 8, 18, "r");
  }
  return y;
}

class BaseChart {
  constructor(cls) {
    this.el = document.createElement("canvas");
    this.el.className = `chart ${cls}`;
    this.tip = new ChartTip();
    this.points = [];            // [{x, y, lines:[t1,t2,t3]}] hover targets
    this.hover = null;
    this.el.addEventListener("mousemove", (e) => this._move(e));
    this.el.addEventListener("mouseleave", () => this._leave());
    onResize(this.el, () => this.paint());
  }

  _move(e) {
    const r = this.el.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    let best = null, bd = 1e9;
    for (const p of this.points) {
      const d = Math.hypot(p.x - mx, p.y - my);
      if (d < bd) { bd = d; best = p; }
    }
    const hit = best && bd <= 9 ? best : null;
    if (hit !== this.hover) { this.hover = hit; this.paint(); }
    if (!hit) { this.tip.hide(); return; }
    this.tip.lines(...hit.lines);
    this.tip.atCursor(e.clientX, e.clientY);
  }

  _leave() {
    this.hover = null;
    this.tip.hide();
    this.paint();
  }

  emptyGrid(ctx, w, h) {
    // _empty_grid: graph paper 0-100 wpm with nothing drawn on it
    const plot = { x: 34, y: 8, w: w - 34 - 10, h: h - 8 - 14 };
    const y = yAxis(ctx, plot, 100, 20);
    const grid = mix(C.PANEL, C.TEXT, 0.10), minorC = mix(C.PANEL, C.TEXT, 0.045);
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const x = plot.x + (i * plot.w) / 5;
      ctx.strokeStyle = grid; line(ctx, H(x), plot.y, H(x), plot.y + plot.h);
      if (i < 5) {
        ctx.strokeStyle = minorC;
        for (let k = 1; k <= 3; k++) line(ctx, H(x + (k * plot.w) / 20), plot.y, H(x + (k * plot.w) / 20), plot.y + plot.h);
      }
    }
    ctx.strokeStyle = grid;
    line(ctx, plot.x, H(y(0)), plot.x + plot.w, H(y(0)));
  }

  drawDots(ctx, pts, r) {
    for (const p of pts) {
      ctx.fillStyle = C.TEXT;
      ctx.strokeStyle = C.PANEL;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(p.x, p.y, p === this.hover ? r + 1.5 : r, 0, 7); ctx.fill(); ctx.stroke();
    }
  }
}

/** One day: each test as a point (x = test number), dashed day average. */
export class DayChart extends BaseChart {
  constructor() { super("daychart"); this.rows = []; }

  set(rows) { this.rows = rows; this.paint(); }

  paint() {
    const { ctx, w, h } = fitCanvas(this.el);
    if (!w) return;
    this.points = [];
    const rows = this.rows;
    if (!rows.length) { this.emptyGrid(ctx, w, h); return; }
    const vals = rows.map((r) => r.wpm), n = vals.length;
    const mean = vals.reduce((a, b) => a + b, 0) / n;
    const [top, step] = niceY(Math.max(...vals));
    const legendH = 30;
    const plot = { x: 34, y: 8, w: w - 34 - 10, h: h - 8 - 26 - legendH };
    const y = yAxis(ctx, plot, top, step);
    const x = (v) => plot.x + ((v - 0.5) / n) * plot.w;
    // x ticks: anchored at 1, every ceil(n/10)
    const k = Math.max(1, Math.ceil(n / 10));
    ctx.font = lcdFont(13); ctx.fillStyle = C.LIGHT;
    ctx.strokeStyle = mix(C.PANEL, C.TEXT, 0.10);
    line(ctx, plot.x, H(plot.y + plot.h), plot.x + plot.w, H(plot.y + plot.h));
    for (let t = 1; t <= n; t += k) {
      line(ctx, H(x(t)), plot.y + plot.h, H(x(t)), plot.y + plot.h + 4);
      textIn(ctx, String(t), x(t) - 20, plot.y + plot.h + 6, 40, 16, "c");
    }
    ctx.strokeStyle = C.LIGHT; ctx.lineWidth = 1.4; ctx.setLineDash([5.6, 2.8]);
    line(ctx, x(0.5), y(mean), x(n + 0.5), y(mean));
    ctx.setLineDash([]);
    ctx.strokeStyle = C.TEXT; ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath();
    vals.forEach((v, i) => (i ? ctx.lineTo(x(i + 1), y(v)) : ctx.moveTo(x(i + 1), y(v))));
    ctx.stroke();
    this.points = rows.map((r, i) => {
      const t = parseTs(r.ts);
      return { x: x(i + 1), y: y(r.wpm), lines: [`${r.wpm.toFixed(1)} WPM`,
        `accuracy ${r.acc.toFixed(1)}%  ·  raw ${r.raw.toFixed(0)}`,
        `test ${i + 1}  ·  ${r.mode}s  ·  ${strftime(t, "%H:%M")}`] };
    });
    this.drawDots(ctx, this.points, 4.5);
    // legend (bottom): Day average, Each test
    ctx.font = uiFont(13);
    const items = [["dash", "Day average"], ["line", "Each test"]];
    const widths = items.map(([, t]) => 22 + ctx.measureText(t).width);
    let lx = plot.x + plot.w / 2 - (widths.reduce((a, b) => a + b, 0) + 18) / 2;
    const ly = h - legendH / 2 + 2;
    items.forEach(([kind, t], i) => {
      ctx.fillStyle = kind === "dash" ? C.LIGHT : C.TEXT;
      ctx.fillRect(lx, ly - 5, 12, 10);
      ctx.fillStyle = C.LIGHT;
      textIn(ctx, t, lx + 18, ly - 9, 200, 18, "l");
      lx += widths[i] + 18;
    });
  }
}

/** All time: one point per day (its average) on a date axis, a flat fill under it. */
export class LifeChart extends BaseChart {
  constructor() { super("lifechart"); this.rows = []; }

  set(rows) { this.rows = rows; this.paint(); }

  paint() {
    const { ctx, w, h } = fitCanvas(this.el);
    if (!w) return;
    this.points = [];
    const rows = this.rows;
    if (!rows.length) { this.emptyGrid(ctx, w, h); return; }
    const byDay = new Map();
    for (const r of rows) {
      const d = r.ts.slice(0, 10);
      if (!byDay.has(d)) byDay.set(d, []);
      byDay.get(d).push(r);
    }
    const days = [...byDay.keys()].sort();
    const info = days.map((d) => {
      const dr = byDay.get(d);
      const v = dr.reduce((s, r) => s + r.wpm, 0) / dr.length;
      const t = dayToDate(d);
      t.setHours(12);
      return { d, t: t.getTime(), v, n: dr.length, best: Math.max(...dr.map((r) => r.wpm)),
        acc: dr.reduce((s, r) => s + r.acc, 0) / dr.length };
    });
    const bestDay = Math.max(...info.map((q) => q.v));
    const [top, step] = niceY(bestDay);
    const plot = { x: 34, y: 8, w: w - 34 - 18, h: h - 8 - 26 };
    const y = yAxis(ctx, plot, top, step);
    const first = parseTs(rows[0].ts), last = parseTs(rows[rows.length - 1].ts);
    const lo = new Date(first.getFullYear(), first.getMonth(), first.getDate()).getTime() - 12 * 3600e3;
    const hi = new Date(last.getFullYear(), last.getMonth(), last.getDate(), 23, 59).getTime() + 12 * 3600e3;
    const x = (t) => plot.x + ((t - lo) / (hi - lo)) * plot.w;
    const ticks = Math.min(6, Math.max(2, info.length + 2));
    ctx.font = lcdFont(13); ctx.fillStyle = C.LIGHT; ctx.lineWidth = 1;
    ctx.strokeStyle = mix(C.PANEL, C.TEXT, 0.10);
    line(ctx, plot.x, H(plot.y + plot.h), plot.x + plot.w, H(plot.y + plot.h));
    for (let i = 0; i < ticks; i++) {
      const t = lo + ((hi - lo) * i) / (ticks - 1);
      const tx = x(t);
      line(ctx, H(tx), plot.y + plot.h, H(tx), plot.y + plot.h + 4);
      const lab = strftime(new Date(t), "%d %b");
      textIn(ctx, lab, Math.min(Math.max(tx - 30, plot.x - 20), w - 60), plot.y + plot.h + 6, 60, 16, "c");
    }
    // flat light fill under the line, then the line and dots
    ctx.fillStyle = mix(C.PANEL, C.TEXT, 0.08);
    ctx.beginPath();
    ctx.moveTo(x(info[0].t), y(0));
    for (const q of info) ctx.lineTo(x(q.t), y(q.v));
    ctx.lineTo(x(info[info.length - 1].t), y(0));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = C.TEXT; ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath();
    info.forEach((q, i) => (i ? ctx.lineTo(x(q.t), y(q.v)) : ctx.moveTo(x(q.t), y(q.v))));
    ctx.stroke();
    this.points = info.map((q) => ({ x: x(q.t), y: y(q.v), lines: [`${q.v.toFixed(1)} WPM avg`,
      `accuracy ${q.acc.toFixed(1)}%  ·  best ${q.best.toFixed(1)}`,
      `${strftime(dayToDate(q.d), "%a %d %b")}  ·  ${plural(q.n, "test")}`] }));
    this.drawDots(ctx, this.points, 3.5);
  }
}

/** A key's accuracy or speed, day by day: dots per day (bigger = more presses) and a
 *  rolling average over the last 5 practice days (weighted by presses). */
export class TrendChart {
  static MIN_DAY_N = 3;
  static ROLL = 5;

  constructor() {
    this.el = document.createElement("canvas");
    this.el.className = "chart trendchart";
    this.pts = []; this.mode = "acc"; this.hover = null;
    this.tip = new ChartTip();
    this.el.addEventListener("mousemove", (e) => this._move(e));
    this.el.addEventListener("mouseleave", () => { this.hover = null; this.tip.hide(); this.paint(); });
    onResize(this.el, () => this.paint());
  }

  set(daily, mode) {
    this.mode = mode;
    const pts = [];
    for (const [d, hits, misses, latSum, latN] of daily) {
      const n = hits + misses;
      if (mode === "acc") {
        if (n < TrendChart.MIN_DAY_N) continue;
        pts.push([d, (hits / n) * 100, n, hits, n]);
      } else {
        if (latN < TrendChart.MIN_DAY_N) continue;
        pts.push([d, latSum / latN, latN, latSum, latN]);
      }
    }
    this.pts = pts.map(([d, v, n], i) => {
      const win = pts.slice(Math.max(0, i - TrendChart.ROLL + 1), i + 1);
      const roll = (win.reduce((s, q) => s + q[3], 0) / win.reduce((s, q) => s + q[4], 0)) * (mode === "acc" ? 100 : 1);
      return { d, v, n, roll };
    });
    this.hover = null;
    this.el.style.height = this.pts.length >= 2 ? "220px" : "56px";
    this.paint();
  }

  fmt(v) {
    return this.mode === "acc" ? `${v.toFixed(1)}%` : `${v.toFixed(0)} ms`;
  }

  _frame(w, h) {
    return { x: 48, y: 12, w: Math.max(10, w - 48 - 16), h: Math.max(10, h - 12 - 30) };
  }

  _range() {
    const vals = [...this.pts.map((p) => p.v), ...this.pts.map((p) => p.roll)];
    if (this.mode === "acc") {
      const lo = Math.max(0, Math.floor((Math.min(...vals) - 2) / 5) * 5);
      const l = Math.min(lo, 90);
      return [l, 100, 100 - l <= 30 ? 5 : 10];
    }
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const pad = Math.max(10, (hi - lo) * 0.15);
    const step = hi - lo < 60 ? 10 : hi - lo < 150 ? 25 : 50;
    return [Math.max(0, Math.floor((lo - pad) / step) * step), Math.ceil((hi + pad) / step) * step, step];
  }

  _xy(r, i, v, lo, hi) {
    const d0 = this.pts[0].d, d1 = this.pts[this.pts.length - 1].d;
    const span = (dayToDate(d1) - dayToDate(d0)) / 86400e3;
    const x = span === 0 ? r.x + r.w / 2 : r.x + (Math.round((dayToDate(this.pts[i].d) - dayToDate(d0)) / 86400e3) / span) * r.w;
    return [x, r.y + r.h - ((v - lo) / (hi - lo)) * r.h];
  }

  paint() {
    const { ctx, w, h } = fitCanvas(this.el);
    if (!w) return;
    if (this.pts.length < 2) {
      ctx.fillStyle = C.LIGHT; ctx.font = uiFont(13);
      textIn(ctx, "Practise on a couple of different days and your trend shows up here.", 0, 0, w, h, "c");
      return;
    }
    const r = this._frame(w, h);
    const [lo, hi, step] = this._range();
    ctx.font = uiFont(11); ctx.lineWidth = 1;
    for (let v = lo; v <= hi + 0.01; v += step) {
      const yy = r.y + r.h - ((v - lo) / (hi - lo)) * r.h;
      ctx.strokeStyle = C.LINE; line(ctx, r.x, H(yy), r.x + r.w, H(yy));
      ctx.fillStyle = C.LIGHT;
      textIn(ctx, this.mode === "acc" ? `${v.toFixed(0)}%` : v.toFixed(0), 0, yy - 8, r.x - 8, 16, "r");
    }
    const d0 = dayToDate(this.pts[0].d), d1 = dayToDate(this.pts[this.pts.length - 1].d);
    const span = Math.max(1, Math.round((d1 - d0) / 86400e3));
    const nLab = Math.max(2, Math.min(7, Math.floor(r.w / 110)));
    const seen = new Set();
    for (let k = 0; k < nLab; k++) {
      const off = Math.round((span * k) / (nLab - 1));
      if (seen.has(off)) continue;
      seen.add(off);
      const d = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + off);
      let x = r.x + (off / span) * r.w;
      x = Math.min(Math.max(x, r.x + 20), w - 36);
      textIn(ctx, strftime(d, "%d %b"), x - 34, r.y + r.h + 8, 68, 16, "c");
    }
    if (this.hover !== null) {
      const [px] = this._xy(r, this.hover, this.pts[this.hover].v, lo, hi);
      ctx.strokeStyle = mix(C.PANEL, C.TEXT, 0.25); ctx.setLineDash([4, 2]);
      line(ctx, H(px), r.y, H(px), r.y + r.h);
      ctx.setLineDash([]);
    }
    const nmax = Math.max(...this.pts.map((p) => p.n));
    ctx.globalAlpha = 0.30; ctx.fillStyle = C.TEXT;
    this.pts.forEach((p, i) => dot(ctx, ...this._xy(r, i, p.v, lo, hi), 2.5 + 3.5 * Math.sqrt(p.n / nmax)));
    ctx.globalAlpha = 1;
    ctx.strokeStyle = C.TEXT; ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath();
    this.pts.forEach((p, i) => { const q = this._xy(r, i, p.roll, lo, hi); i ? ctx.lineTo(...q) : ctx.moveTo(...q); });
    ctx.stroke();
    if (this.hover !== null) {
      ctx.fillStyle = C.TEXT; ctx.strokeStyle = C.PANEL; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(...this._xy(r, this.hover, this.pts[this.hover].roll, lo, hi), 5, 0, 7); ctx.fill(); ctx.stroke();
    }
  }

  _move(e) {
    if (this.pts.length < 2) return;
    const rect = this.el.getBoundingClientRect();
    const r = this._frame(rect.width, rect.height);
    const [lo, hi] = this._range();
    const mx = e.clientX - rect.left;
    let i = 0, bd = 1e9;
    this.pts.forEach((_, j) => {
      const d = Math.abs(this._xy(r, j, 0, lo, hi)[0] - mx);
      if (d < bd) { bd = d; i = j; }
    });
    const hit = bd > 40 ? null : i;
    if (hit !== this.hover) { this.hover = hit; this.paint(); }
    if (hit === null) { this.tip.hide(); return; }
    const p = this.pts[hit];
    const unit = this.mode === "acc" ? "presses" : "timed presses";
    this.tip.lines(this.fmt(p.v), strftime(dayToDate(p.d), "%a %d %b %Y"), `${p.n} ${unit}   •   trend ${this.fmt(p.roll)}`);
    this.tip.atCursor(e.clientX, e.clientY);
  }
}
