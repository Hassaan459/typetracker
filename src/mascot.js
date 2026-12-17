// Port of class Mascot + Bubble + cat_image: Tippo, a tiny pixel-art cat that walks around
// the window. He treats cards, keys and LCDs as platforms: hops onto one, walks across
// and jumps off at the end, never overlapping anything. He hides while you type.
import { C, FACTS } from "./core.js";
import { h } from "./ui.js";

const INK = "#1e1f26";
const CAT_BODY = {
  0: ".........B....B.", 1: ".........BB..BB.", 2: ".........BBBBBB.", 3: ".........BBEBEB.",
  4: ".........BBBLNL.", 5: "...BBBBBBCCCC...", 6: "..BDBDBDBBBBB...", 7: "..BBDBDBDBBBB...", 8: "..BBLLLLLLLBB...",
};
const CAT_TAILS = {
  up: { 2: "D...............", 3: "B...............", 4: "B...............", 5: ".B..............", 6: ".B.............." },
  dn: { 6: ".B..............", 7: ".B..............", 8: "B...............", 9: "B...............", 10: "D..............." },
};
const CAT_LEGS = {
  stand: { 9: "...B.B....B.B...", 10: "...B.B....B.B...", 11: "...L.L....L.L..." },
  walk: { 9: "..B...B..B...B..", 10: "..B...B..B...B..", 11: "..L...L..L...L.." },
};
const cache = new Map();

function palette(isLight, accent) {
  return isLight ? { B: "#5b5b68", D: "#3e3e4a", L: "#d7d2c8", N: "#e08fa0", E: "#f6d56a", C: accent }
    : { B: "#e9a85f", D: "#c27f3a", L: "#f8ead3", N: "#e68ba2", E: INK, C: accent };
}

function catImage(tail, legs, blink, facing, pal) {
  const k = [tail, legs, blink, facing, pal.B, pal.C].join("|");
  let c = cache.get(k);
  if (c) return c;
  const grid = Array.from({ length: 12 }, () => Array(16).fill("."));
  for (const layer of [CAT_BODY, CAT_TAILS[tail], CAT_LEGS[legs]]) {
    for (const [y, row] of Object.entries(layer)) [...row].forEach((ch, x) => { if (ch !== ".") grid[y][x] = ch; });
  }
  c = document.createElement("canvas");
  c.width = 16; c.height = 12;
  const ctx = c.getContext("2d");
  grid.forEach((row, y) => row.forEach((ch, x) => {
    if (ch === "E" && blink) ch = "D";
    if (ch === ".") return;
    ctx.fillStyle = pal[ch];
    ctx.fillRect(facing < 0 ? 15 - x : x, y, 1, 1);
  }));
  cache.set(k, c);
  return c;
}

const W = 64, BASE = 58, SCALE = 3, SPEED = 80, HALF_W = 27, CAT_H = 40, EDGE = 2, GROUND_PAD = 4;
const MIN_SEG = 6, MAXUP = 110, MAXRISE = 130, MAXREACH = 60, CLEAR = 12, HUMP = 14;
const ACTS = { flip: 0.85, hop: 0.45, wiggle: 0.9 };
// things he must never overlap
const SOLID = ".key, .card, .lcd, .chip, .wordchip, .paper, .field, .slider, .toggle, .swatch, .colordot, .kbd, .lencap, .greet, .pagetitle, .logo, .casenote, .statuslights, .history, .heat, canvas.wheel, .menu, .dialog";
const rand = (a, b) => a + Math.random() * (b - a);

export class Mascot {
  constructor(app) {
    this.app = app;
    this.el = h("canvas.mascot", { title: "Tippo", "aria-hidden": "true" });
    this.el.width = W * 2; this.el.height = W * 2;
    this.bubble = h("div.bubble", { "aria-live": "polite" });
    this.bubble.hidden = true;
    document.body.append(this.el, this.bubble);
    this.enabled = true;
    const now = performance.now() / 1000;
    Object.assign(this, { obs: [], segs: [], seg: null, homeless: true, platT: 0,
      fx: Math.max(60, innerWidth - 90), fy: innerHeight - GROUND_PAD, mode: "walk", air: null, facing: -1,
      goal: 0, goalKind: "end", goalDir: -1, walking: false, restUntil: now + 1, nextIdle: now + 8, nextTalk: now + 40,
      act: null, actT: 0, jump: 0, ang: 0, sx: 1, sy: 1, landT: 0, t: 0, last: now, alpha: 0,
      blinkT: -1, nextBlink: now + 2, speakUntil: 0, prevState: "idle", pending: null, clicks: [], bag: [] });
    this.el.addEventListener("mousedown", (e) => { e.preventDefault(); this.click(); });
    window.addEventListener("resize", () => { this.seg = null; this.platT = 0; });
    window.addEventListener("scroll", () => { this.platT = 0; }, { passive: true });
    const loop = (t) => { this.step(t / 1000); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    this.el.hidden = true;
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (!on) this.bubble.hidden = true;
  }

  invalidate() { this.platT = 0; }

  stateChanged() { this.platT = 0; }

  greet() {
    if (!this.enabled || this.app.testState() === "running") return;
    const hr = new Date().getHours();
    const hello = hr < 12 ? "morning" : hr < 17 ? "afternoon" : "evening";
    const name = this.app.prefs.name.trim();
    this.do("hop");
    this.say(name ? `${hello}, ${name}.` : `good ${hello}.`, 3.5);
  }

  do(name) {
    if (name === "wave") name = "hop";
    if (this.mode !== "walk") return;
    for (const n of { flip: ["flip", "hop", "wiggle"], hop: ["hop", "wiggle"], wiggle: ["wiggle"] }[name] || []) {
      if (this.actRoom(n)) { this.act = n; this.actT = 0; this.walking = false; return; }
    }
  }

  say(text, secs) {
    secs = secs || Math.max(3.5, text.length * 0.055 + 2);
    this.bubble.textContent = text;
    this.speakUntil = performance.now() / 1000 + secs;
    this.walking = false;
  }

  fact() {
    if (!this.bag.length) {
      this.bag = [...FACTS, ...this.app.mascotLines()];
      for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; }
    }
    return this.bag.pop();
  }

  click() {
    const now = performance.now() / 1000;
    this.clicks = [...this.clicks.filter((c) => now - c < 3), now];
    if (this.clicks.length >= 5) {
      this.clicks = [];
      this.do("wiggle");
      this.say("ok ok, that tickles.", 3);
    } else if (Math.random() < 0.5) {
      this.do("flip");
      this.say(["mrrp.", "ta-da.", "nailed it.", "you saw that, right?", "tippo, at your service."][Math.floor(Math.random() * 5)], 2.2);
    } else {
      this.do("hop");
      this.say(this.fact());
    }
  }

  // ------------------------------------------------------------ what's around
  collect() {
    const obs = [];
    const H = innerHeight, Wd = document.documentElement.clientWidth;
    for (const el of document.querySelectorAll(SOLID)) {
      if (el.closest("[hidden]") || el.offsetParent === null && getComputedStyle(el).position !== "fixed") continue;
      if (getComputedStyle(el).visibility === "hidden") continue;
      const r = el.getBoundingClientRect();
      const x0 = Math.max(0, r.left), x1 = Math.min(Wd, r.right), y0 = Math.max(0, r.top), y1 = Math.min(H, r.bottom);
      if (x1 - x0 < 4 || y1 - y0 < 4) continue;
      obs.push({ x0, x1, y0, y1, topReal: r.top >= 0 });
    }
    this.obs = obs;
    this.W = Wd; this.H = H;
    this.segs = this.segments(Wd, H, obs);
  }

  boxFree(x0, x1, y0, y1) {
    return !this.obs.some((o) => o.x0 < x1 - 0.5 && o.x1 > x0 + 0.5 && o.y0 < y1 - 2.5 && o.y1 > y0 + 0.5);
  }

  segments(Wd, H, obs) {
    const gy = H - GROUND_PAD, lo = HALF_W + EDGE, hi = Wd - HALF_W - EDGE, segs = [];
    const add = (y, x0, x1, ground) => {
      const a0 = Math.max(lo, x0), b0 = Math.min(hi, x1);
      if (b0 - a0 < MIN_SEG) return;
      const top = y - CAT_H;
      const blocked = obs.filter((o) => o.y0 < y - 2.5 && o.y1 > top + 0.5).map((o) => [o.x0 - HALF_W, o.x1 + HALF_W]).sort((a, b) => a[0] - b[0]);
      let cur = a0;
      for (const [bx0, bx1] of blocked) {
        if (bx1 <= cur) continue;
        if (bx0 >= b0) break;
        if (bx0 - cur >= MIN_SEG) segs.push({ y, a: cur, b: bx0, ground });
        cur = Math.max(cur, bx1);
      }
      if (b0 - cur >= MIN_SEG) segs.push({ y, a: cur, b: b0, ground });
    };
    add(gy, lo, hi, true);
    const tops = obs.filter((o) => o.topReal).sort((a, b) => Math.round(a.y0 / 3) - Math.round(b.y0 / 3) || a.x0 - b.x0);
    const plats = [];
    for (const o of tops) {
      const p = plats[plats.length - 1];
      if (p && Math.abs(p.y - o.y0) <= 2.5 && o.x0 - p.x1 <= 12) p.x1 = Math.max(p.x1, o.x1);
      else plats.push({ y: o.y0, x0: o.x0, x1: o.x1 });
    }
    for (const p of plats) {
      const rise = gy - p.y;
      if (rise < 8 || rise > MAXRISE || p.y - CAT_H < EDGE) continue;
      add(p.y, p.x0 + 8, p.x1 - 8, false);
    }
    return segs;
  }

  locate(x, y) {
    let best = null, bd = 1e9;
    for (const s of this.segs) if (s.a - 8 <= x && x <= s.b + 8) { const d = Math.abs(s.y - y); if (d < bd) { best = s; bd = d; } }
    return bd <= 30 ? best : null;
  }

  adopt() {
    if (!this.segs.length) { this.homeless = true; this.seg = null; this.air = null; this.mode = "walk"; this.act = null; return; }
    if (this.homeless) this.relocate();
    else if (this.mode === "walk") this.seg = this.locate(this.fx, this.fy);
  }

  relocate() {
    let best = null, bd = 1e9;
    for (const s of this.segs) {
      const cx = Math.min(s.b, Math.max(s.a, this.fx));
      const d = Math.abs(cx - this.fx) + 0.5 * Math.abs(s.y - this.fy) + (s.ground ? 0 : 200);
      if (d < bd) { best = s; bd = d; }
    }
    this.air = null; this.mode = "walk"; this.act = null;
    if (!best) { this.homeless = true; this.seg = null; return; }
    this.homeless = false;
    this.seg = best;
    this.fx = Math.min(best.b, Math.max(best.a, this.fx));
    this.fy = best.y;
    this.alpha = 0;
    this.restUntil = performance.now() / 1000 + 0.5;
    this.newGoal();
  }

  recover() {
    let best = null;
    for (const s of this.segs) if (s.a - 2 <= this.fx && this.fx <= s.b + 2 && s.y > this.fy + 3 && (!best || s.y < best.y)) best = s;
    if (best && this.boxFree(this.fx - HALF_W, this.fx + HALF_W, this.fy - CAT_H, best.y)) {
      const d = best.y - this.fy;
      this.air = { kind: "drop", x0: this.fx, y0: this.fy, x1: this.fx, y1: best.y, T: Math.min(0.7, 0.16 + d / 1500), t: 0 };
      this.mode = "air"; this.walking = false; this.act = null;
    } else this.relocate();
  }

  actRoom(name) {
    if (!this.seg || this.mode !== "walk") return false;
    const [half, up] = { flip: [32, 92], hop: [HALF_W, CAT_H + 18] }[name] || [HALF_W, CAT_H + 6];
    const x = this.fx, y = this.seg.y;
    if (x - half < EDGE || x + half > this.W - EDGE || y - up < EDGE) return false;
    return this.boxFree(x - half, x + half, y - up, y);
  }

  transition(seg, d) {
    const e = d > 0 ? seg.b : seg.a;
    let best = null, bestGap = 1e9;
    for (const T of this.segs) {
      if (T === seg) continue;
      const dy = seg.y - T.y;
      if (Math.abs(dy) <= 3 || dy > MAXUP) continue;
      const gap = d > 0 ? T.a - e : e - T.b;
      if (gap < -2 || gap > MAXREACH) continue;
      const inset = Math.min(10, (T.b - T.a) * 0.3);
      const tx = d > 0 ? T.a + inset : T.b - inset;
      if (dy > 0) {
        const top = T.y - CLEAR - CAT_H;
        if (top < EDGE || !this.boxFree(e - HALF_W, e + HALF_W, top, seg.y)
          || !this.boxFree(Math.min(e, tx) - HALF_W, Math.max(e, tx) + HALF_W, top, T.y)) continue;
      } else {
        const top = seg.y - HUMP - CAT_H;
        if (top < EDGE || !this.boxFree(Math.min(e, tx) - HALF_W, Math.max(e, tx) + HALF_W, top, seg.y)
          || !this.boxFree(tx - HALF_W, tx + HALF_W, seg.y - CAT_H, T.y)) continue;
      }
      if (gap < bestGap) { best = { T, tx }; bestGap = gap; }
    }
    return best;
  }

  jumpTo({ T, tx }) {
    if (this.seg) this.fy = this.seg.y;
    const dy = this.fy - T.y;
    this.air = dy > 0 ? { kind: "up", T: 0.42 + dy / 500 } : { kind: "down", T: 0.45 + -dy / 700 };
    Object.assign(this.air, { x0: this.fx, y0: this.fy, x1: tx, y1: T.y, t: 0 });
    if (Math.abs(tx - this.fx) > 2) this.facing = tx > this.fx ? 1 : -1;
    this.mode = "air"; this.walking = false; this.act = null;
  }

  airStep(dt) {
    const a = this.air;
    if (!a) { this.mode = "walk"; return; }
    a.t += dt;
    const p = Math.min(1, a.t / a.T);
    let x, y;
    if (a.kind === "up") {
      const apex = a.y1 - CLEAR;
      if (p < 0.55) { const q = p / 0.55; y = a.y0 + (apex - a.y0) * (1 - (1 - q) ** 2); }
      else { const r = (p - 0.55) / 0.45; y = apex + (a.y1 - apex) * r * r; }
      const u = Math.max(0, (p - 0.4) / 0.6);
      x = a.x0 + (a.x1 - a.x0) * u * u * (3 - 2 * u);
    } else if (a.kind === "down") {
      if (p < 0.65) { const q = p / 0.65; x = a.x0 + (a.x1 - a.x0) * q * q * (3 - 2 * q); y = a.y0 - HUMP * Math.sin(Math.PI * q); }
      else { const r = (p - 0.65) / 0.35; x = a.x1; y = a.y0 + (a.y1 - a.y0) * r * r; }
    } else { x = a.x0; y = a.y0 + (a.y1 - a.y0) * p * p; }
    this.fx = x; this.fy = y;
    const s = Math.sin(Math.PI * p);
    this.sy = 1 + 0.10 * s; this.sx = 1 - 0.06 * s;
    if (p >= 1) {
      this.fx = a.x1; this.fy = a.y1;
      this.air = null; this.mode = "walk"; this.landT = 0.14;
      this.restUntil = performance.now() / 1000 + 0.25;
      this.seg = this.locate(this.fx, this.fy);
      if (this.seg) this.newGoal();
    }
  }

  newGoal() {
    const s = this.seg;
    if (!s) return;
    if (s.ground && s.b - s.a > 120 && Math.random() < 0.35) { this.goalKind = "spot"; this.goal = rand(s.a + 30, s.b - 30); }
    else { this.goalKind = "end"; this.goalDir = this.facing; }
  }

  rest(lo, hi, p = 0) {
    this.restUntil = performance.now() / 1000 + rand(lo, hi);
    if (Math.random() < p) this.do(["hop", "hop", "flip", "wiggle"][Math.floor(Math.random() * 4)]);
  }

  arrived() {
    this.walking = false;
    if (!this.seg) return;
    if (this.goalKind === "spot") { this.rest(1.2, 3.5, 0.5); this.goalKind = "end"; this.goalDir = this.facing; return; }
    const d = this.goalDir;
    const plan = this.transition(this.seg, d);
    if (plan && Math.random() < 0.9) { this.jumpTo(plan); return; }
    this.rest(1, 3, 0.5);
    this.facing = -d; this.goalKind = "end"; this.goalDir = -d;
  }

  walkStep(dt, now, speaking) {
    const s = this.seg;
    this.fx = Math.min(s.b, Math.max(s.a, this.fx));
    this.fy += (s.y - this.fy) * Math.min(1, dt * 14);
    this.goal = this.goalKind === "end" ? (this.goalDir > 0 ? s.b : s.a) : Math.min(s.b, Math.max(s.a, this.goal));
    if (this.act || speaking || now < this.restUntil) { this.walking = false; return; }
    if (s.ground && now >= this.nextIdle) { this.nextIdle = now + rand(7, 15); this.rest(1, 3, 0.5); return; }
    const dx = this.goal - this.fx, stepPx = SPEED * dt;
    if (Math.abs(dx) <= stepPx) { this.fx = this.goal; this.arrived(); }
    else { this.fx += dx > 0 ? stepPx : -stepPx; this.facing = dx > 0 ? 1 : -1; this.walking = true; }
  }

  step(now) {
    const dt = Math.min(now - this.last, 0.05);
    this.last = now;
    this.t += dt;
    const st = this.app.testState();
    if (st === "running" && this.prevState !== "running") { this.pending = null; this.speakUntil = 0; }
    if (st === "finished" && this.prevState === "running") this.pending = this.app.mascotReact();
    this.prevState = st;
    const away = st === "running" || !this.enabled;
    if (!away && now - this.platT > 0.12) { this.platT = now; this.collect(); this.adopt(); }
    const busy = away || this.homeless;
    this.alpha += ((busy ? 0 : 1) - this.alpha) * (1 - Math.exp(-dt / 0.15));
    if (busy && this.alpha < 0.02) {
      this.alpha = 0;
      this.el.hidden = true;
      this.bubble.hidden = true;
      return;
    }
    this.el.hidden = false;
    let speaking = now < this.speakUntil;
    if (this.pending && this.alpha > 0.7 && this.mode === "walk") {
      const [text, action] = this.pending;
      this.pending = null;
      this.do(action);
      this.say(text, 4.5);
      speaking = true;
    }
    this.jump = 0; this.ang = 0; this.sx = 1; this.sy = 1;
    if (this.act) {
      this.actT += dt;
      const p = Math.min(1, this.actT / ACTS[this.act]);
      const crouch = Math.max(0, 1 - p / 0.15) + Math.max(0, (p - 0.85) / 0.15);
      if (this.act === "flip") { this.jump = 160 * p * (1 - p); this.ang = 360 * (p * p * (3 - 2 * p)) * this.facing; this.sy = 1 - 0.12 * crouch; this.sx = 1 + 0.08 * crouch; }
      else if (this.act === "hop") { this.jump = 64 * p * (1 - p); this.sy = 1 - 0.1 * crouch; this.sx = 1 + 0.06 * crouch; }
      else { this.ang = 8 * Math.sin(p * 6 * Math.PI) * (1 - p); this.jump = 3; }
      if (p >= 1) this.act = null;
    }
    if (this.mode === "walk" && !this.seg && !this.homeless) this.recover();
    if (this.mode === "air") this.airStep(dt);
    else if (this.seg) {
      this.walkStep(dt, now, speaking);
      if (!this.act && !speaking && !this.walking && this.mode === "walk" && this.alpha > 0.9 && now >= this.nextTalk) {
        this.nextTalk = now + rand(40, 80);
        this.do(Math.random() < 0.5 ? "hop" : "wiggle");
        this.say(this.fact());
        speaking = true;
      }
    }
    if (this.landT > 0) { this.landT -= dt; const k = Math.max(0, this.landT / 0.14); this.sy *= 1 - 0.18 * k; this.sx *= 1 + 0.1 * k; }
    if (this.blinkT < 0 && now >= this.nextBlink) this.blinkT = 0;
    if (this.blinkT >= 0) { this.blinkT += dt; if (this.blinkT > 0.15) { this.blinkT = -1; this.nextBlink = now + rand(2, 5); } }
    this.fx = Math.min((this.W || innerWidth) - HALF_W - EDGE, Math.max(HALF_W + EDGE, this.fx));
    this.fy = Math.min(innerHeight - GROUND_PAD, this.fy);
    this.el.style.left = `${Math.round(this.fx - W / 2)}px`;
    this.el.style.top = `${Math.round(this.fy - BASE - this.jump)}px`;
    this.el.classList.toggle("full", this.act === "flip" || this.act === "wiggle");
    this.paint();
    if (speaking || now < this.speakUntil) this.placeBubble();
    else this.bubble.hidden = true;
  }

  placeBubble() {
    const b = this.bubble;
    b.hidden = false;
    b.style.opacity = this.alpha;
    const bw = b.offsetWidth, bh = b.offsetHeight;
    const bx = Math.round(Math.min(Math.max(4, this.fx - bw / 2), innerWidth - bw - 4));
    let by = Math.round(this.fy - this.jump - 44 - bh - 8);
    let below = false;
    if (by < 4) { below = true; by = Math.round(this.fy + 12); }
    by = Math.min(by, innerHeight - bh - 2);
    b.classList.toggle("below", below);
    b.style.setProperty("--tx", `${Math.max(16, Math.min(bw - 16, this.fx - bx))}px`);
    b.style.left = `${bx}px`;
    b.style.top = `${by}px`;
  }

  paint() {
    const ctx = this.el.getContext("2d");
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, W, W);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = this.alpha;
    let legs, tail;
    if (this.mode === "air") { legs = "walk"; tail = "up"; }
    else if (this.walking) { legs = Math.floor(this.t * 7) % 2 ? "walk" : "stand"; tail = "up"; }
    else { legs = "stand"; tail = Math.floor(this.t * 0.9) % 2 ? "up" : "dn"; }
    const bob = this.walking ? -SCALE * (Math.floor(this.t * 7) % 2) : 0;
    const img = catImage(tail, legs, this.blinkT >= 0, this.facing, palette(C.CASE_LIGHT, C.ACCENT));
    const w = 16 * SCALE, hh = 12 * SCALE;
    ctx.translate(W / 2, BASE - hh / 2 + bob + ((1 - this.sy) * hh) / 2);
    ctx.rotate((this.ang * Math.PI) / 180);
    ctx.scale(this.sx, this.sy);
    ctx.drawImage(img, -w / 2, -hh / 2, w, hh);
  }
}
