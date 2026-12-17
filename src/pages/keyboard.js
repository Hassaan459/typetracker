// Port of class KeyboardPage + KeyboardHeat + KeyTip + Chip: the heatmap of your
// keyboard, your weak spots, and how a key (or all keys) changes over time.
import {
  C, mix, rgbToHex, KB_ROWS, KB_UNITS, BASE_KEY, keyScores, physicalTotals, keyChars, addDays, todayIso,
} from "../core.js";
import { h, key, Segmented, PopBox } from "../ui.js";
import { fitCanvas, paintCap, uiFont, textIn, rrect, onResize, animator } from "../draw.js";
import { TrendChart } from "../charts.js";

const MIN_N = 5;

function hsv(hh, s, v) {
  const i = Math.floor(hh * 6), f = hh * 6 - i;
  const p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  const [r, g, b] = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6];
  return rgbToHex(Math.round(r * 255), Math.round(g * 255), Math.round(b * 255));
}

/** t: 0 = strong (green) ... 1 = weak (red). Light paper gets softer, pastel caps. */
const heat = (t) => (C.IS_LIGHT ? hsv((1 - t) * 0.34, 0.34 + 0.12 * t, 0.92) : hsv((1 - t) * 0.34, 0.50, 0.86));

class KeyboardHeat {
  constructor({ onHover, onClick }) {
    this.el = document.createElement("canvas");
    this.el.className = "heat";
    this.scores = {}; this.mode = "acc"; this.hover = null; this.selected = null;
    this.compact = false; this.KEY = 54; this.GAP = 6;
    this.amt = new Map();
    this.cb = { onHover, onClick };
    this.tip = new PopBox("keytip");
    this.anim = animator((dt) => this._step(dt));
    this.el.addEventListener("mousemove", (e) => this._move(e));
    this.el.addEventListener("mouseleave", () => { if (this.hover) { this.setHover(null); this.cb.onHover?.(""); } });
    this.el.addEventListener("mousedown", (e) => {
      const ch = this._keyAt(e);
      if (ch) this.cb.onClick?.(ch);
    });
    onResize(this.el, () => this.paint());
    this._fit();
  }

  _fit() {
    const pitch = this.KEY + this.GAP;
    this.el.style.height = `${10 + KB_ROWS.length * pitch + 40}px`;
    this.el.style.minWidth = `${Math.ceil(KB_UNITS * pitch)}px`;
  }

  set(scores, mode) {
    this.scores = scores;
    this.mode = mode;
    this.paint();
  }

  setCompact(on) {
    this.compact = on;
    [this.KEY, this.GAP] = on ? [40, 5] : [54, 6];
    this._fit();
    this.paint();
  }

  setHover(ch) {
    ch = ch ? BASE_KEY[ch] ?? ch : null;
    if (ch === this.hover) return;
    this.hover = ch;
    this.anim.kick();
    this._updateTip();
  }

  _updateTip() {
    const lay = this.hover ? this._layout().find((k) => k.ch === this.hover) : null;
    if (!lay) { this.tip.hide(); return; }
    const v = this.scores[this.hover];
    const has = v && v.n > 0;
    const col = (val, cap) => h("div.ktcol", h("div.ktval", val), h("div.ktcap", cap));
    this.tip.el.replaceChildren(h("div.ktkey", this.hover.toUpperCase()),
      col(has ? `${v.acc.toFixed(1)}%` : "-", "Accuracy"),
      col(has && v.ms ? `${v.ms.toFixed(0)} ms` : "-", "Speed"),
      col(has ? String(v.n) : "0", "Presses"));
    const cr = this.el.getBoundingClientRect();
    this.tip.nearKey({ left: cr.left + lay.x, top: cr.top + lay.y, width: lay.w, height: lay.h,
      right: cr.left + lay.x + lay.w, bottom: cr.top + lay.y + lay.h });
  }

  hideTip() {
    this.tip.hide();
  }

  _step(dt) {
    const k = 1 - Math.exp(-dt / 0.05);
    let busy = false;
    const keys = new Set([...this.amt.keys(), ...(this.hover ? [this.hover] : [])]);
    for (const ch of keys) {
      const tgt = ch === this.hover ? 1 : 0;
      let a = this.amt.get(ch) || 0;
      a += (tgt - a) * k;
      if (Math.abs(tgt - a) < 0.01) a = tgt; else busy = true;
      if (a <= 0) this.amt.delete(ch); else this.amt.set(ch, a);
    }
    this.paint();
    return busy;
  }

  _range() {
    const v = Object.entries(this.scores).filter(([c, s]) => s.ms && s.n >= MIN_N && c.trim()).map(([, s]) => s.ms).sort((a, b) => a - b);
    return v.length ? [v[0], v[v.length - 1]] : null;
  }

  _layout() {
    const pitch = this.KEY + this.GAP, W = this.el.clientWidth;
    const x0 = (W - KB_UNITS * pitch + this.GAP) / 2;
    const out = [];
    KB_ROWS.forEach((row, r) => {
      let x = x0;
      row.forEach(([k, s, w], i) => {
        if (r === KB_ROWS.length - 1 && i === 0) { x += w * pitch; return; }
        out.push({ x, y: 10 + r * pitch, w: w * pitch - this.GAP, h: this.KEY, ch: k, sym: s });
        x += w * pitch;
      });
    });
    return out;
  }

  _tile(v, med) {
    if (!v || v.n < MIN_N) return null;
    let t;
    if (this.mode === "acc") t = Math.min(1, Math.max(0, (100 - v.acc) / 10));
    else {
      if (!v.ms || !med) return null;
      const [lo, hi] = med;
      t = Math.min(1, Math.max(0, (v.ms - lo) / Math.max(hi - lo, 30)));
    }
    return heat(t);
  }

  paint() {
    const { ctx, w } = fitCanvas(this.el);
    if (!w) return;
    const med = this._range();
    const c = this.compact;
    const big = uiFont(c ? 15 : 19, 700), mid = uiFont(c ? 13 : 16, 700), small = uiFont(c ? 9 : 11, 700), label = uiFont(c ? 9 : 11);
    for (const k of this._layout()) {
      if (k.ch === null) {
        const f = paintCap(ctx, k.x, k.y, k.w, k.h, C.CAP, C.CAP_EDGE, 0, 7, 5);
        ctx.font = label; ctx.fillStyle = mix(C.CAP_TEXT, C.CAP, 0.45);
        ctx.textAlign = "left"; ctx.textBaseline = "bottom";
        ctx.fillText(k.sym, f.x + 8, f.y + f.h - 5);
        continue;
      }
      const col = this._tile(this.scores[k.ch], med);
      const [face, edge, ink] = col ? [col, mix(col, "#000000", 0.30), "#1e1f26"] : [C.CAP, C.CAP_EDGE, mix(C.CAP_TEXT, C.CAP, 0.45)];
      if (k.ch === this.selected) {
        ctx.strokeStyle = C.TEXT; ctx.lineWidth = 2;
        rrect(ctx, k.x - 4, k.y - 4, k.w + 8, k.h + 8, 9); ctx.stroke();
      }
      const f = paintCap(ctx, k.x, k.y, k.w, k.h, face, edge, this.amt.get(k.ch) || 0, 7, 5);
      ctx.fillStyle = ink;
      if (k.sym) {
        ctx.font = small; textIn(ctx, k.sym, f.x, f.y + 3, f.w, f.h / 2 - 3, "c");
        ctx.font = mid; textIn(ctx, k.ch, f.x, f.y + f.h / 2 - 4, f.w, f.h / 2 + 2, "c");
      } else {
        ctx.font = big; textIn(ctx, k.ch.toUpperCase(), f.x, f.y, f.w, f.h, "c");
      }
    }
    // colour legend: five flat swatches from weak to strong
    const cy = 10 + KB_ROWS.length * (this.KEY + this.GAP) + 14, cx = w / 2, sw = 22, gap = 4, gw = 5 * sw + 4 * gap;
    ctx.font = uiFont(11); ctx.fillStyle = C.LIGHT;
    textIn(ctx, "Weak", cx - gw / 2 - 74, cy - 9, 64, 18, "r");
    textIn(ctx, "Strong", cx + gw / 2 + 10, cy - 9, 64, 18, "l");
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = heat(1 - i / 4);
      rrect(ctx, cx - gw / 2 + i * (sw + gap), cy - 5, sw, 10, 2); ctx.fill();
    }
    if (this.hover) this._updateTip();
  }

  _keyAt(e) {
    const r = this.el.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    for (const k of this._layout()) {
      if (k.ch && mx >= k.x - 4 && mx <= k.x + k.w + 4 && my >= k.y - 4 && my <= k.y + k.h + 4) return k.ch;
    }
    return null;
  }

  _move(e) {
    const ch = this._keyAt(e);
    this.el.style.cursor = ch ? "pointer" : "default";
    if (ch !== this.hover) {
      this.setHover(ch);
      this.cb.onHover?.(ch || "");
    }
  }
}

export class KeyboardPage {
  constructor(app) {
    this.app = app;
    this.mode = "acc";
    this.sel = null;
    this.heat = new KeyboardHeat({ onClick: (ch) => this.selectKey(ch) });
    this.viewSeg = new Segmented(["Overview", "Progress"], (v) => this.setView(v));
    this.modeSeg = new Segmented(["Accuracy", "Speed"], (t) => this.setMode(t === "Accuracy" ? "acc" : "spd"));
    this.heatTitle = h("div.paneltitle", "Heatmap");
    this.heatHint = h("div.cardtitle", "Hover a key for its stats, click it to see its progress. Keys turn red when you miss them or hit them slowly. Uncoloured keys need at least 5 presses.");
    this.heatCard = h("div.card.panelcard", this.heatTitle, h("div.heatwrap", this.heat.el), this.heatHint);

    this.weakRow = this.makeRow("Least accurate");
    this.slowRow = this.makeRow("Slowest");
    this.wordRow = this.makeRow("Most missed words");
    this.rowsBox = h("div.rowsbox", this.weakRow.el, this.slowRow.el, this.wordRow.el);
    this.emptyLbl = h("div.cardtitle", "Take a few tests and your keyboard fills in as you type.");
    this.practice = key("Practice my weak keys", "accent", () => app.practiceWeak());
    this.practiceWords = key("Practice trouble words", "soft", () => app.practiceTrouble());
    this.sumCard = h("div.card.panelcard", h("div.paneltitle", "Weak spots"), this.rowsBox, this.emptyLbl,
      h("div.btnrow", this.practice, this.practiceWords));

    this.trendTitle = h("div.trendtitle");
    this.allBtn = key("Show all keys", "soft", () => this.selectKey(null));
    this.trend = new TrendChart();
    this.trendNote = h("div.cardtitle");
    this.upRow = this.makeRow("Improved this week");
    this.downRow = this.makeRow("Slipped this week");
    this.fixedRow = this.makeRow("Words you've fixed");
    this.progCard = h("div.card.panelcard.progcard", h("div.trendhead", this.trendTitle, h("div.grow"), this.allBtn),
      this.trend.el, this.trendNote, h("div.rowsbox.cmp", this.upRow.el, this.downRow.el, this.fixedRow.el));

    this.el = h("section.page", { "data-page": "keyboard" },
      h("div.pagein", h("div.headrow.kbhead", h("h1.pagetitle", "Your keyboard"), this.viewSeg.el, h("div.grow"), this.modeSeg.el),
        this.heatCard, this.sumCard, this.progCard));
    this.setView("Overview");
  }

  onShow() {
    this.heat.paint();
    this.trend.paint();
  }

  onHide() {
    this.heat.hideTip();
  }

  makeRow(title) {
    const chips = h("div.chips");
    return { el: h("div.kbrow", h("div.cardtitle.rowlbl", title), chips), chips };
  }

  setView(view) {
    if (this.viewSeg.cur !== view) this.viewSeg.set(view);
    const prog = view === "Progress";
    this.heat.setCompact(prog);
    this.heatHint.hidden = prog;
    this.heatTitle.textContent = prog ? "Click a key to see its trend" : "Heatmap";
    this.sumCard.hidden = prog;
    this.progCard.hidden = !prog;
  }

  /** Chips: keycaps; hovering one lights up its key, clicking shows its trend. */
  fill(row, items) {
    this.heat.setHover(null);
    row.chips.replaceChildren(...items.map(([ch, text]) => {
      const c = h("button.chip", { type: "button" }, h("span.chipkey", ch.toUpperCase()), h("span.chipval", text));
      c.addEventListener("mouseenter", () => this.heat.setHover(ch));
      c.addEventListener("mouseleave", () => this.heat.setHover(null));
      c.addEventListener("click", () => this.selectKey(ch));
      return c;
    }));
  }

  note(row, text) {
    row.chips.replaceChildren(h("span.cardtitle", text));
  }

  fillWords(row, words, empty = "Words you fumble more than once will show up here.") {
    if (!words.length && empty) { this.note(row, empty); return; }
    row.chips.replaceChildren(...words.map((it) => {
      const [w, a, b] = it;
      return h("span.wordchip", h("span.chipword", w), h("span.chipval", it.length === 3 ? `${b}/${a}` : a));
    }));
  }

  selectKey(ch) {
    ch = ch ? BASE_KEY[ch] ?? ch : ch;
    if (ch && this.viewSeg.cur !== "Progress") {
      this.sel = ch;
      this.setView("Progress");
    } else {
      this.sel = ch === null || ch === this.sel ? null : ch;
    }
    this.refreshTrend();
  }

  refreshTrend() {
    const acc = this.mode === "acc";
    const what = acc ? "accuracy" : "time per key (lower is faster)";
    this.trendTitle.replaceChildren(h("span.who", this.sel ? h("span", "Key ", h("b", this.sel.toUpperCase())) : "All keys"),
      h("span.what", `   •   ${what} by day`));
    this.allBtn.hidden = this.sel === null;
    this.heat.selected = this.sel;
    this.heat.paint();
    this.trend.set(this.app.store.keyDaily(this.sel ? keyChars(this.sel) : null), this.mode);
    const pts = this.trend.pts;
    if (pts.length >= 2) {
      const first = pts[0].roll, last = pts[pts.length - 1].roll;
      const change = acc ? last - first : first - last;
      const days = Math.round((new Date(pts[pts.length - 1].d) - new Date(pts[0].d)) / 86400e3);
      const msg = acc ? `${Math.abs(change).toFixed(1)} points ${change >= 0 ? "better" : "worse"}`
        : `${Math.abs(change).toFixed(0)} ms ${change >= 0 ? "faster" : "slower"}`;
      this.trendNote.textContent = `Trend over ${days} days: ${this.trend.fmt(first)} → ${this.trend.fmt(last)} (${msg})`;
      this.trendNote.hidden = false;
    } else this.trendNote.hidden = true;
  }

  refreshCompare() {
    const acc = this.mode === "acc", store = this.app.store, today = todayIso();
    const recent = keyScores(store.keyWindow(addDays(today, -6), today));
    const base = keyScores(store.keyWindow(addDays(today, -34), addDays(today, -7)));
    const deltas = [];
    for (const [c, r] of Object.entries(recent)) {
      const b = base[c];
      if (!c.trim() || !b || r.n < 10 || b.n < 10) continue;
      if (acc) deltas.push([c, r.acc - b.acc]);
      else if (r.ms && b.ms) deltas.push([c, b.ms - r.ms]);
    }
    const lim = acc ? 0.5 : 4;
    const fmt = acc ? (d) => `${d >= 0 ? "+" : ""}${d.toFixed(1)}%` : (d) => `${-d >= 0 ? "+" : ""}${(-d).toFixed(0)} ms`;
    const ups = deltas.filter((t) => t[1] >= lim).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const downs = deltas.filter((t) => t[1] <= -lim).sort((a, b) => a[1] - b[1]).slice(0, 5);
    if (!deltas.length) {
      this.note(this.upRow, "Needs tests from this week and the weeks before to compare.");
      this.note(this.downRow, "–");
    } else {
      if (ups.length) this.fill(this.upRow, ups.map(([c, d]) => [c, fmt(d)]));
      else this.note(this.upRow, "No key clearly better than the last few weeks yet.");
      if (downs.length) this.fill(this.downRow, downs.map(([c, d]) => [c, fmt(d)]));
      else this.note(this.downRow, "Nothing slipped. Nice.");
    }
    this.fillWords(this.fixedRow, store.fixedWords(6).map(([w, m]) => [w, `missed ${m}×`]),
      "Trouble words you start typing cleanly land here.");
  }

  setMode(m) {
    this.mode = m;
    this.refresh();
  }

  refresh() {
    const store = this.app.store;
    const totals = store.keyTotals();
    const scores = keyScores(totals);
    this.heat.set(keyScores(physicalTotals(totals)), this.mode);
    const rated = Object.entries(scores).filter(([c, v]) => v.n >= MIN_N && c.trim());
    this.rowsBox.hidden = !rated.length;
    this.emptyLbl.hidden = rated.length > 0;
    this.refreshTrend();
    this.refreshCompare();
    this.practiceWords.hidden = store.troubleWords().length < 5;
    if (!rated.length) return;
    const weak = [...rated].sort((a, b) => a[1].acc - b[1].acc).slice(0, 5);
    const slow = rated.filter(([, v]) => v.ms).sort((a, b) => b[1].ms - a[1].ms).slice(0, 5);
    this.fill(this.weakRow, weak.map(([c, v]) => [c, `${v.acc.toFixed(0)}%`]));
    this.fill(this.slowRow, slow.map(([c, v]) => [c, `${v.ms.toFixed(0)} ms`]));
    this.fillWords(this.wordRow, store.troubleWords(5));
  }
}
