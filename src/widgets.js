// Hand-painted widgets: StatusLights, SpeedChart, MiniSpark, Celebration, LevelDisplay.
// Each is a port of the class of the same name in typetracker.py.
import { C, mix, niceMax, LEVELS, ledOff, plural } from "./core.js";
import { fitCanvas, rrect, paintLcd, lcdFont, uiFont, silk, textIn, line, dot, onResize, animator } from "./draw.js";
import { ChartTip } from "./ui.js";

const canvas = (cls) => {
  const c = document.createElement("canvas");
  c.className = cls;
  return c;
};

// ------------------------------------------------------------ StatusLights
/** Streak (small LCD) and today's tests (LEDs) like a keyboard's lock lights. */
export class StatusLights {
  constructor() {
    this.el = canvas("statuslights");
    this.streak = 0; this.done = 0; this.goal = 5;
  }

  set(streak, done, goal) {
    Object.assign(this, { streak, done, goal: Math.max(1, goal) });
    this.paint();
  }

  paint() {
    const LABEL_H = 16, WIN_H = 30, PITCH = 15;
    const n = this.goal <= 10 ? this.goal : 10;
    const goalW = Math.max(2 * 12 + (n - 1) * PITCH + 10, 110);
    const m = document.createElement("canvas").getContext("2d");
    m.font = lcdFont(18);
    const sw = Math.round(m.measureText("000 days").width) + 26;
    const W = sw + 18 + goalW, H = LABEL_H + 4 + WIN_H + 2;
    const { ctx } = fitCanvas(this.el, W, H);
    const top = LABEL_H + 4, gx = W - goalW, sx = gx - 18 - sw;
    silk(ctx, 10);
    ctx.fillStyle = C.CASE_DIM;
    const mark = this.done >= this.goal ? "  ✓" : "";
    textIn(ctx, `TODAY  ${Math.min(this.done, 999)}/${this.goal}${mark}`, gx, 0, goalW, LABEL_H, "r");
    textIn(ctx, "STREAK", sx, 0, sw, LABEL_H, "l");
    ctx.letterSpacing = "0px";
    paintLcd(ctx, sx + 1, top, sw - 2, WIN_H, 5);
    ctx.font = lcdFont(18);
    ctx.fillStyle = this.streak ? C.LCD_TEXT : C.LCD_DIM;
    textIn(ctx, plural(this.streak, "day"), sx + 13, top, sw - 26, WIN_H, "l");
    paintLcd(ctx, gx + 1, top, goalW - 2, WIN_H, 5);
    const lit = this.goal <= 10 ? Math.min(this.done, this.goal)
      : Math.ceil(Math.min(this.done, this.goal) / this.goal * 10);
    const span = (n - 1) * PITCH + (this.goal <= 10 ? 8 : PITCH - 4);
    const x = gx + 1 + (goalW - 2) / 2 - span / 2, cy = top + WIN_H / 2;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i < lit ? C.LCD_TEXT : ledOff();
      if (this.goal <= 10) dot(ctx, x + 4 + i * PITCH, cy, 4);
      else {
        rrect(ctx, x + i * PITCH, cy - 5, PITCH - 4, 10, 1.5);
        ctx.fill();
      }
    }
  }
}

// ------------------------------------------------------------ SpeedChart
/** Your speed through the test, second by second. Bars: raw keystroke speed in that
 *  second. Line: WPM so far. Dashed: your best run. Red marks: errors. */
export class SpeedChart {
  constructor() {
    this.el = canvas("speedchart");
    this.wpm = []; this.raw = []; this.best = []; this.errs = [];
    this.hover = null;
    this.tip = new ChartTip();
    this.el.addEventListener("mousemove", (e) => this._move(e));
    this.el.addEventListener("mouseleave", () => { this.hover = null; this.tip.hide(); this.paint(); });
    onResize(this.el, () => this.paint());
  }

  set(wpm, raw, best, errs) {
    Object.assign(this, { wpm, raw, best, errs, hover: null });
    this.paint();
  }

  _frame(w, h) {
    const L = 40, R = 14, T = 26, B = 26;
    return { x: L, y: T, w: Math.max(10, w - L - R), h: Math.max(10, h - T - B) };
  }

  paint() {
    const { ctx, w, h } = fitCanvas(this.el);
    if (!this.wpm.length || !w) return;
    const r = this._frame(w, h);
    const [top, step] = niceMax(Math.max(...this.wpm, ...this.raw, ...this.best, 10) * 1.08);
    const n = this.wpm.length, bw = r.w / n, bottom = r.y + r.h;
    const y = (v) => bottom - (v / top) * r.h;
    const xi = (i) => r.x + (i + 0.5) * bw;
    ctx.font = uiFont(11);
    for (let v = 0; v <= top; v += step) {
      ctx.strokeStyle = C.LINE; ctx.lineWidth = 1;
      line(ctx, r.x, Math.round(y(v)) + 0.5, r.x + r.w, Math.round(y(v)) + 0.5);
      ctx.fillStyle = C.LIGHT;
      textIn(ctx, String(v), 0, y(v) - 8, r.x - 8, 16, "r");
    }
    const every = n <= 30 ? 5 : 10;
    for (let i = 0; i < n; i++) {
      const s = i + 1;
      if (s === 1 || s % every === 0) textIn(ctx, `${s}s`, xi(i) - 20, bottom + 6, 40, 16, "c");
    }
    if (this.hover !== null) {
      ctx.fillStyle = mix(C.PANEL, C.TEXT, 0.07);
      ctx.fillRect(r.x + this.hover * bw, r.y - 6, bw, r.h + 6);
    }
    ctx.fillStyle = mix(C.PANEL, C.DIM, 0.45);
    const gap = Math.min(3, bw * 0.25);
    this.raw.forEach((v, i) => { if (v > 0) ctx.fillRect(r.x + i * bw + gap / 2, y(v), bw - gap, bottom - y(v)); });
    const path = (vals) => {
      ctx.beginPath();
      vals.forEach((v, i) => (i ? ctx.lineTo(xi(i), y(v)) : ctx.moveTo(xi(i), y(v))));
      ctx.stroke();
    };
    if (this.best.length) {
      ctx.strokeStyle = C.LIGHT; ctx.lineWidth = 1.6; ctx.setLineDash([6.4, 3.2]); ctx.lineCap = "butt";
      path(this.best);
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = C.TEXT; ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.lineJoin = "round";
    path(this.wpm);
    ctx.strokeStyle = C.BAD; ctx.lineWidth = 2;
    this.errs.forEach((c, i) => {
      if (!c) return;
      const cx = xi(i), cy = Math.max(r.y - 12, y(Math.max(this.wpm[i], this.raw[i])) - 10), d = 3.2;
      line(ctx, cx - d, cy - d, cx + d, cy + d);
      line(ctx, cx - d, cy + d, cx + d, cy - d);
    });
    if (this.hover !== null) {
      ctx.fillStyle = C.TEXT; ctx.strokeStyle = C.PANEL; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(xi(this.hover), y(this.wpm[this.hover]), 5, 0, 7); ctx.fill(); ctx.stroke();
    }
    // legend
    ctx.font = uiFont(11);
    let x = r.x;
    const items = [["line", C.TEXT, "wpm"], ["bar", mix(C.PANEL, C.DIM, 0.6), "raw"]];
    if (this.best.length) items.push(["dash", C.LIGHT, "personal best"]);
    if (this.errs.some(Boolean)) items.push(["x", C.BAD, "errors"]);
    const cy = 9;
    for (const [kind, col, txt] of items) {
      ctx.strokeStyle = col; ctx.fillStyle = col;
      if (kind === "line") { ctx.lineWidth = 2.6; ctx.lineCap = "round"; line(ctx, x, cy, x + 14, cy); }
      else if (kind === "dash") { ctx.lineWidth = 1.6; ctx.setLineDash([6.4, 3.2]); ctx.lineCap = "butt"; line(ctx, x, cy, x + 14, cy); ctx.setLineDash([]); }
      else if (kind === "bar") ctx.fillRect(x + 3, cy - 5, 8, 10);
      else { ctx.lineWidth = 2; ctx.lineCap = "round"; line(ctx, x + 4, cy - 3, x + 10, cy + 3); line(ctx, x + 4, cy + 3, x + 10, cy - 3); }
      ctx.fillStyle = C.LIGHT;
      const tw = ctx.measureText(txt).width;
      textIn(ctx, txt, x + 20, cy - 8, tw + 4, 16, "l");
      x += 20 + tw + 18;
    }
  }

  _move(e) {
    if (!this.wpm.length) return;
    const rect = this.el.getBoundingClientRect();
    const r = this._frame(rect.width, rect.height);
    const i0 = Math.floor((e.clientX - rect.left - r.x) / (r.w / this.wpm.length));
    const i = i0 >= 0 && i0 < this.wpm.length ? i0 : null;
    if (i !== this.hover) { this.hover = i; this.paint(); }
    if (i === null) { this.tip.hide(); return; }
    const errs = this.errs[i];
    let third = plural(errs, "error");
    if (this.best.length) {
      const diff = this.wpm[i] - this.best[i];
      third += `   •   ${diff >= 0 ? "+" : ""}${diff.toFixed(0)} vs best`;
    }
    this.tip.lines(`${this.wpm[i].toFixed(0)} wpm`, `at ${i + 1}s   •   raw ${this.raw[i].toFixed(0)}`, third);
    this.tip.atCursor(e.clientX, e.clientY);
  }
}

// ------------------------------------------------------------ MiniSpark
export class MiniSpark {
  constructor() {
    this.el = canvas("minispark");
    this.vals = [];
  }

  set(vals) {
    this.vals = vals;
    this.el.hidden = vals.length < 2;
    this.paint();
  }

  paint() {
    if (this.vals.length < 2) return;
    const { ctx } = fitCanvas(this.el, 240, 46);
    const lo = Math.min(...this.vals), hi = Math.max(...this.vals), span = Math.max(hi - lo, 1);
    const w = 240 - 12, h = 46 - 12, pad = 6;
    const pts = this.vals.map((v, i) => [pad + (i * w) / (this.vals.length - 1), pad + h - ((v - lo) / span) * h]);
    const c = mix(C.PANEL, C.LIGHT, 0.6);
    ctx.strokeStyle = c; ctx.lineWidth = 1.6; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    ctx.fillStyle = c;
    pts.slice(0, -1).forEach(([x, y]) => dot(ctx, x, y, 2.2));
    ctx.fillStyle = C.TEXT;
    dot(ctx, ...pts[pts.length - 1], 4.5);
  }
}

// ------------------------------------------------------------ Celebration
/** Transparent overlay: confetti + LCD banners (level up, new best, daily goal). */
export class Celebration {
  constructor() {
    this.el = canvas("celebration");
    this.el.hidden = true;
    this.particles = []; this.queue = []; this.banner = null;
    this.anim = animator((dt) => this._step(dt));
  }

  clear() {
    this.anim.stop();
    this.particles = []; this.queue = []; this.banner = null;
    this.el.hidden = true;
  }

  burst(n = 140) {
    const w = innerWidth, h = innerHeight;
    const colors = [C.ACCENT, "#ff6e9c", "#4fc3f7", "#7ee081", "#b388ff", "#ffd166"];
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI * 0.88 + Math.random() * Math.PI * 0.76;
      const sp = 350 + Math.random() * 600;
      this.particles.push({ x: w / 2 + (Math.random() * 180 - 90), y: h * 0.42,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, rot: Math.random() * 360,
        vr: Math.random() * 1080 - 540, size: 7 + Math.random() * 6,
        color: colors[Math.floor(Math.random() * colors.length)], life: 1.8 + Math.random(), age: 0 });
    }
    this._start();
  }

  showBanner(title, sub) {
    this.queue.push({ title, sub, t: 0 });
    this._start();
  }

  _start() {
    this.el.hidden = false;
    this.anim.kick();
  }

  _step(dt) {
    for (const q of this.particles) {
      q.vy += 1100 * dt;
      q.vx *= Math.exp(-dt * 0.7);
      q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt; q.age += dt;
    }
    this.particles = this.particles.filter((q) => q.age < q.life && q.y < innerHeight + 40);
    if (!this.banner && this.queue.length) this.banner = this.queue.shift();
    else if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t > 3) this.banner = null;
    }
    this.paint();
    if (!this.particles.length && !this.banner && !this.queue.length) {
      this.el.hidden = true;
      return false;
    }
    return true;
  }

  paint() {
    const { ctx, w, h } = fitCanvas(this.el, innerWidth, innerHeight);
    for (const q of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, (q.life - q.age) / 0.5));
      ctx.translate(q.x, q.y);
      ctx.rotate((q.rot * Math.PI) / 180);
      ctx.fillStyle = q.color;
      ctx.fillRect(-q.size / 2, -q.size / 3, q.size, q.size * 0.6);
      ctx.restore();
    }
    const b = this.banner;
    if (!b) return;
    const t = b.t;
    const alpha = Math.min(1, t / 0.25) * (1 - Math.max(0, (t - 2.4) / 0.6));
    const u = Math.min(1, t / 0.4) - 1;
    const scale = 0.85 + 0.15 * (1 + 2.70158 * u ** 3 + 1.70158 * u ** 2);
    ctx.save();
    ctx.translate(w / 2, h * 0.36);
    ctx.scale(scale, scale);
    ctx.globalAlpha = Math.max(0, alpha);
    rrect(ctx, -280, -72, 560, 144, 8);
    ctx.fillStyle = C.LCD; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = C.LCD_EDGE; ctx.stroke();
    ctx.font = lcdFont(40); ctx.fillStyle = C.LCD_TEXT;
    textIn(ctx, b.title, -280, -62, 560, 70, "c");
    ctx.font = lcdFont(17); ctx.fillStyle = C.LCD_DIM;
    textIn(ctx, b.sub, -270, 14, 540, 44, "c");
    ctx.restore();
  }
}

// ------------------------------------------------------------ LevelDisplay
/** The Stats headline: average of the last 10 on the left; level, LED meter and the
 *  level thresholds as a scale on the right. */
export class LevelDisplay {
  constructor() {
    this.el = canvas("leveldisplay");
    this.avg = null; this.level = ""; this.note = "";
    onResize(this.el, () => this.paint());
  }

  set(avg, level, note) {
    Object.assign(this, { avg, level, note });
    this.paint();
  }

  paint() {
    const { ctx, w, h } = fitCanvas(this.el);
    if (!w) return;
    const r = { x: 1, y: 1, w: w - 2, h: h - 2 };
    paintLcd(ctx, r.x, r.y, r.w, r.h);
    const dim = C.LCD_DIM, lit = C.LCD_TEXT, off = ledOff();
    const L = { x: r.x + 22, y: r.y + 14, w: 250, h: r.h - 28 };
    ctx.font = lcdFont(12); ctx.fillStyle = dim;
    textIn(ctx, "wpm · last 10 tests", L.x, L.y, L.w, 16, "l");
    ctx.font = lcdFont(68); ctx.fillStyle = lit;
    textIn(ctx, this.avg !== null ? this.avg.toFixed(1) : "–", L.x, L.y + 16, L.w, L.h - 16, "l");
    const sep = L.x + L.w + 10;
    ctx.strokeStyle = mix(C.LCD, C.LCD_TEXT, 0.14); ctx.lineWidth = 1;
    line(ctx, sep + 0.5, r.y + 16, sep + 0.5, r.y + r.h - 16);
    const R = { x: sep + 26, y: r.y + 14, w: r.x + r.w - sep - 26 - 22 };
    ctx.font = lcdFont(22); ctx.fillStyle = this.avg !== null ? lit : dim;
    textIn(ctx, this.avg !== null ? this.level.toUpperCase() : "NO LEVEL YET", R.x, R.y, R.w, 26, "l");
    ctx.font = lcdFont(12); ctx.fillStyle = dim;
    textIn(ctx, this.note, R.x, R.y, R.w, 26, "r");
    const top = Math.max(120, Math.ceil((this.avg || 0) / 20) * 20);
    const n = 60, gap = 3, sw = (R.w - gap * (n - 1)) / n, my = R.y + 42;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = this.avg !== null && (i * top) / n < this.avg ? lit : off;
      ctx.fillRect(R.x + i * (sw + gap), my, sw, 18);
    }
    ctx.font = lcdFont(11); ctx.strokeStyle = dim; ctx.fillStyle = dim;
    for (const lv of LEVELS.slice(1)) {
      const x = R.x + (lv[0] / top) * (R.w + gap);
      line(ctx, x - gap / 2, my + 22, x - gap / 2, my + 27);
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.fillText(String(lv[0]), x, my + 29);
    }
  }
}
