// Port of class TypingArea: paints the words itself on a flat sheet of paper. 3 visible
// lines, a thin accent caret that glides to the next character, smooth line scrolling.
// Typed letters light up in the accent, mistakes are red, a wrong word gets one underline.
import { C, mix, readable } from "./core.js";
import { fitCanvas, rrect, uiFont, animator } from "./draw.js";

const PAD_X = 28, PAD_Y = 22;
export const MAX_EXTRA = 6;

export class TypingArea {
  constructor({ onChar, onSpace, onBackspace, onRestart }) {
    this.cb = { onChar, onSpace, onBackspace, onRestart };
    this.el = document.createElement("canvas");
    this.el.className = "paper typing";
    this.el.tabIndex = 0;
    this.el.setAttribute("role", "textbox");
    this.el.setAttribute("aria-label", "Typing test. Type the words shown.");
    this.words = []; this.pos = []; this.adv = []; this.lines = [];
    this.idx = 0; this.cur = ""; this.typed = [];
    this.family = "Courier Prime"; this.px = 30; this.accent = "#ff8a1f";
    this.lh = 48; this.cx = this.cy = this.sy = 0; this.cw = 10;
    this.caretAlpha = 1; this._line = 0; this._lw = -1; this._laidN = 0;
    this.advCache = new Map();
    this.ghostFn = null; this.ghostT0 = 0;
    this.focused = false;
    this.anim = animator((dt) => this._step(dt));
    this.el.addEventListener("keydown", (e) => this._key(e));
    this.el.addEventListener("focus", () => { this.focused = true; this.paint(); });
    this.el.addEventListener("blur", () => { this.focused = false; this.paint(); });
    this.el.addEventListener("mousedown", () => setTimeout(() => this.el.focus(), 0));
    this.ctx = this.el.getContext("2d");
    new ResizeObserver(() => {
      const w = this.el.clientWidth;
      if (w && w !== this._lw) {
        this._lw = w;
        this.relayout();
      }
    }).observe(this.el);
  }

  focus() {
    this.el.focus({ preventScroll: true });
  }

  setStyle(family, px, accent) {
    this.family = family;
    this.px = px;
    this.accent = accent;
    this.advCache.clear();
    this.relayout();
  }

  _font() {
    return `400 ${this.px}px '${this.family}','Courier Prime',monospace`;
  }

  newTest(words, typed) {
    this.words = words;
    this.typed = typed;
    this.ghostFn = null;
    this.idx = 0;
    this.cur = "";
    this._laidN = 0;
    this.caretAlpha = 1;
    this.relayout(true);
  }

  setWords(words, snap = true) {
    this.words = words;
    this.relayout(snap, !snap);
  }

  setState(idx, cur, typed, snap = false) {
    this.idx = idx; this.cur = cur; this.typed = typed;
    if (typed.length !== this._laidN) this.relayout(false, true);
    const [tx, ty, ts, line] = this._targets();
    if (snap) {
      this.cx = tx; this.cy = ty; this.sy = ts;
    } else if (line !== this._line) {
      this.cx = tx; this.cy = ty;
      this.caretAlpha = 0;
    }
    this._line = line;
    this.anim.kick();
    this.paint();
  }

  _advances(text) {
    let a = this.advCache.get(text);
    if (!a) {
      if (this.advCache.size > 4000) this.advCache.clear();
      const ctx = this.ctx;
      ctx.font = this._font();
      ctx.letterSpacing = "0px";
      a = [0];
      for (let k = 1; k <= text.length; k++) a.push(ctx.measureText(text.slice(0, k)).width);
      this.advCache.set(text, a);
    }
    return a;
  }

  _metrics() {
    const ctx = this.ctx;
    ctx.font = this._font();
    const m = ctx.measureText("Hg");
    // Qt takes the ascent from the font's Windows metrics, which puts the text a little
    // lower in each line than the browser's hhea ascent; match the desktop placement.
    const h0 = (m.fontBoundingBoxAscent ?? this.px * 0.8) + (m.fontBoundingBoxDescent ?? this.px * 0.25);
    const asc = (m.fontBoundingBoxAscent ?? this.px * 0.8) + this.px * 0.13;
    const desc = h0 - asc;
    return { asc, desc, height: asc + desc, space: ctx.measureText(" ").width };
  }

  relayout(snap = true, lock = false) {
    this.fm = this._metrics();
    this.lh = this.fm.height * 1.6;
    const H = Math.floor(this.lh * 3 + 2 * PAD_Y);
    if (this.el.style.height !== `${H}px`) this.el.style.height = `${H}px`;
    const maxw = Math.max(120, (this.el.clientWidth || 800) - 2 * PAD_X);
    const space = this.fm.space;
    const locked = lock ? this.pos.slice(0, this.typed.length).map((p) => p[1]) : [];
    this.pos = []; this.adv = []; this.lines = [];
    let x = 0, line = 0, start = 0;
    this.words.forEach((w, i) => {
      const shown = i < this.typed.length ? this._committed(i) : w;
      const a = this._advances(shown);
      const ww = a[a.length - 1];
      if (i < locked.length) {
        if (locked[i] !== line) {
          this.lines.push([start, i]);
          start = i; line = locked[i]; x = 0;
        }
      } else if (x > 0 && x + ww > maxw) {
        this.lines.push([start, i]);
        start = i; line += 1; x = 0;
      }
      this.pos.push([x, line]);
      this.adv.push(a);
      x += ww + space;
    });
    this.lines.push([start, this.words.length]);
    this._laidN = this.typed.length;
    if (snap) {
      const [tx, ty, ts, l] = this._targets();
      this.cx = tx; this.cy = ty; this.sy = ts; this._line = l;
      this.cw = this._caretW();
      this.caretAlpha = 1;
    }
    this.paint();
  }

  /** A finished word: the letters you typed, plus any letters you skipped. */
  _committed(i) {
    const t = this.typed[i], w = this.words[i];
    return w + t.slice(w.length);
  }

  _curShown() {
    if (!this.words.length || this.idx >= this.words.length) return "";
    const w = this.words[this.idx];
    return w + this.cur.slice(w.length);
  }

  _extraW() {
    if (!this.words.length || this.idx >= this.words.length || this.idx >= this.adv.length) return 0;
    const a = this._advances(this._curShown()), b = this.adv[this.idx];
    return a[a.length - 1] - b[b.length - 1];
  }

  _targets() {
    if (!this.words.length || this.idx >= this.pos.length) return [0, 0, 0, 0];
    const [x, line] = this.pos[this.idx];
    const a = this._advances(this._curShown());
    return [x + a[this.cur.length], line * this.lh, Math.max(0, line - 1) * this.lh, line];
  }

  _caretW() {
    if (!this.words.length || this.idx >= this.words.length) return this.fm.space;
    const a = this._advances(this._curShown());
    const k = this.cur.length;
    return k < a.length - 1 ? a[k + 1] - a[k] : this.fm.space;
  }

  _step(dt) {
    const k = 1 - Math.exp(-dt / 0.055);
    const [tx, ty, ts] = this._targets();
    this.cx += (tx - this.cx) * k;
    this.cy += (ty - this.cy) * k;
    this.sy += (ts - this.sy) * k;
    const tw = this._caretW();
    this.cw += (tw - this.cw) * k;
    if (this.caretAlpha < 1) this.caretAlpha = Math.min(1, this.caretAlpha + dt / 0.15);
    let more = true;
    if (Math.abs(tx - this.cx) < 0.3 && Math.abs(ty - this.cy) < 0.3 && Math.abs(ts - this.sy) < 0.3
        && Math.abs(tw - this.cw) < 0.3 && this.caretAlpha >= 1 && !this.ghostFn) {
      this.cx = tx; this.cy = ty; this.sy = ts; this.cw = tw;
      more = false;
    }
    this.paint();
    return more;
  }

  /** fn(seconds) -> how many characters the ghost has typed by then. */
  startGhost(fn) {
    this.ghostFn = fn;
    this.ghostT0 = performance.now();
    this.anim.kick();
  }

  stopGhost() {
    this.ghostFn = null;
    this.paint();
  }

  _ghostPoint() {
    if (!this.ghostFn || !this.words.length) return null;
    const n = Math.max(0, this.ghostFn((performance.now() - this.ghostT0) / 1000));
    let k = Math.floor(n), i = 0;
    for (;;) {
      if (i >= this.words.length) return null;
      const len = this.words[i].length + 1;
      if (k < len) break;
      k -= len;
      i += 1;
    }
    if (i >= this.pos.length || i >= this.adv.length) return null;
    const a = i === this.idx ? this._advances(this._curShown()) : this.adv[i];
    k = Math.min(k, a.length - 1);
    const nxt = a[Math.min(k + 1, a.length - 1)];
    let [x, line] = this.pos[i];
    x += a[k] + (nxt - a[k]) * (n - Math.floor(n));
    if (i > this.idx && this.idx < this.pos.length && line === this.pos[this.idx][1]) x += this._extraW();
    return [x, line];
  }

  _key(e) {
    const mods = e.ctrlKey || e.metaKey;
    if (e.key === "Backspace") {
      e.preventDefault();
      this.cb.onBackspace(!!(e.ctrlKey || e.altKey || e.metaKey));
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      this.cb.onRestart();
      return;
    }
    if (mods && !e.altKey) return;           // Ctrl shortcuts pass through (Ctrl+Alt = AltGr)
    if (e.key === " ") {
      e.preventDefault();
      this.cb.onSpace();
    } else if (e.key.length === 1) {
      e.preventDefault();
      this.cb.onChar(e.key);
    }
  }

  paint() {
    if (!this.el.isConnected || !this.fm) return;
    const W = this.el.clientWidth, H = this.el.clientHeight;
    if (!W || !H) return;
    const { ctx } = fitCanvas(this.el);
    ctx.fillStyle = C.PANEL;
    rrect(ctx, 0, 0, W, H, 6);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.rect(PAD_X - 6, PAD_Y, W - 2 * PAD_X + 12, this.lh * 3);
    ctx.clip();
    ctx.font = this._font();
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    const fm = this.fm, glyphH = fm.height, yoff = (this.lh - glyphH) / 2;
    const extra = this._extraW();
    const curLine = this.idx < this.pos.length ? this.pos[this.idx][1] : 0;
    const bad = C.BAD, dim = C.DIM;
    const errDy = Math.max(2.5, fm.desc * 0.5);
    const typedC = readable(this.accent, C.PANEL, C.TEXT, 3.0);
    // wrong letters must not depend on telling the accent from red: a tinted box behind
    // each one and a strong, bold red letter (web-only change; the desktop app only recolours)
    const boxBg = mix(C.PANEL, C.BAD, C.IS_LIGHT ? 0.20 : 0.40);
    const badC = readable(C.BAD, boxBg, C.TEXT, 4.5);
    const boldFont = this._font().replace(/^400 /, "700 ");
    const normFont = this._font();
    const drawBad = (ch, x, base) => {
      const w = ctx.measureText(ch).width;
      const a = ctx.globalAlpha;
      ctx.fillStyle = boxBg;
      rrect(ctx, x - 1.5, base - this.px * 0.80, w + 3, this.px * 1.04, Math.max(2, this.px * 0.12));
      ctx.fill();
      ctx.font = boldFont;
      ctx.fillStyle = badC;
      ctx.globalAlpha = a;
      ctx.fillText(ch, x + (w - ctx.measureText(ch).width) / 2, base);
      ctx.font = normFont;
    };
    const light = mix(C.DIM, C.TEXT, 0.45);
    const first = Math.max(0, Math.floor(this.sy / this.lh));
    for (let ln = first; ln < Math.min(this.lines.length, first + 5); ln++) {
      const sy = ln * this.lh - this.sy;
      ctx.globalAlpha = sy < 0 ? Math.max(0, 1 + sy / this.lh) : 1;
      const base = PAD_Y + sy + yoff + fm.asc;
      const [start, end] = this.lines[ln];
      const marks = [];
      for (let i = start; i < end; i++) {
        const word = this.words[i];
        let x0 = PAD_X + this.pos[i][0];
        if (ln === curLine && i > this.idx) x0 += extra;
        if (i < this.idx) {
          const typed = this.typed[i], a = this.adv[i];
          const shown = this._committed(i);
          for (let j = 0; j < shown.length; j++) {
            let ch = shown[j];
            if (j < typed.length) {
              const ok = j < word.length && word[j] === typed[j];
              if (j >= word.length) ch = typed[j];
              ctx.globalAlpha = (sy < 0 ? Math.max(0, 1 + sy / this.lh) : 1);
              if (!ok) { drawBad(ch, x0 + a[j], base); continue; }
              ctx.fillStyle = typedC;
            } else {
              ctx.fillStyle = bad;                        // letters you skipped
              ctx.globalAlpha = (sy < 0 ? Math.max(0, 1 + sy / this.lh) : 1) * (120 / 255);
            }
            ctx.fillText(ch, x0 + a[j], base);
          }
          ctx.globalAlpha = sy < 0 ? Math.max(0, 1 + sy / this.lh) : 1;
          if (typed !== word) marks.push([x0, x0 + a[a.length - 1], base]);
        } else if (i === this.idx) {
          const shown = this._curShown();
          const sa = this._advances(shown);
          for (let j = 0; j < shown.length; j++) {
            let ch = shown[j];
            if (j < this.cur.length) {
              const ok = j < word.length && word[j] === this.cur[j];
              if (j >= word.length) ch = this.cur[j];
              if (!ok) { drawBad(ch, x0 + sa[j], base); continue; }
              ctx.fillStyle = typedC;
            } else {
              ctx.fillStyle = light;
            }
            ctx.fillText(ch, x0 + sa[j], base);
          }
        } else {
          ctx.fillStyle = dim;
          ctx.fillText(word, x0, base);
        }
      }
      ctx.strokeStyle = bad;
      ctx.lineWidth = 1.6;
      ctx.lineCap = "butt";
      const a0 = ctx.globalAlpha;
      ctx.globalAlpha = a0 * (170 / 255);
      for (const [xa, xb, b] of marks) {
        ctx.beginPath();
        ctx.moveTo(xa, b + errDy);
        ctx.lineTo(xb, b + errDy);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    const gp = this._ghostPoint();
    if (gp) {
      const gx = PAD_X + gp[0], gy = PAD_Y + (gp[1] * this.lh - this.sy) + yoff;
      ctx.globalAlpha = 150 / 255;
      ctx.fillStyle = C.LIGHT;
      ctx.fillRect(gx - 1, gy + 2, 2, glyphH - 4);
      ctx.globalAlpha = 1;
    }
    if (this.focused) {                        // caret: a thin accent bar
      const cx = PAD_X + this.cx, cy = PAD_Y + (this.cy - this.sy) + yoff;
      ctx.globalAlpha = this.caretAlpha;
      ctx.fillStyle = this.accent;
      rrect(ctx, cx - 1.2, cy + 2, 2.6, glyphH - 4, 1.3);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (!this.focused) {
      ctx.globalAlpha = 225 / 255;
      ctx.fillStyle = C.PANEL;
      rrect(ctx, 0, 0, W, H, 6);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.font = uiFont(17);
      ctx.fillStyle = C.TEXT;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Click here to focus, then start typing", W / 2, H / 2);
    }
  }
}
