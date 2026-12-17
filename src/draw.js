// Canvas helpers shared by every hand-painted widget (the QPainter code in the Python).
import { C, BUNDLED_LCD_FONT } from "./core.js";
import { uiFamily } from "./theme.js";

export const uiFont = (px, weight = 400) => `${weight} ${px}px ${uiFamily()}`;
export const lcdFont = (px) => `400 ${px}px '${BUNDLED_LCD_FONT}',Consolas,monospace`;
/** silk_font: small bold spaced-out capitals, like labels printed on a keyboard case. */
export function silk(ctx, px = 10) {
  ctx.font = uiFont(px, 700);
  ctx.letterSpacing = "1.4px";
}

/** Size a canvas to its CSS box at device resolution; returns the 2d context in CSS px. */
export function fitCanvas(canvas, w = null, h = null) {
  const dpr = window.devicePixelRatio || 1;
  const cw = w ?? canvas.clientWidth, ch = h ?? canvas.clientHeight;
  if (w !== null) canvas.style.width = `${w}px`;
  if (h !== null) canvas.style.height = `${h}px`;
  const W = Math.max(1, Math.round(cw * dpr)), H = Math.max(1, Math.round(ch * dpr));
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  ctx.letterSpacing = "0px";
  return { ctx, w: cw, h: ch };
}

export function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), Math.max(0, Math.min(r, w / 2, h / 2)));
}

/** A flat keycap: the face sits on a darker edge that shows `depth` px at the bottom
 *  (and 1 px around the sides). down: 0 = up ... 1 = pressed. Returns the face rect. */
export function paintCap(ctx, x, y, w, h, face, edge, down = 0, radius = 6, depth = 4) {
  const d = (depth - 1) * down;
  ctx.fillStyle = edge;
  rrect(ctx, x, y + d, w, h - d, radius);
  ctx.fill();
  const f = { x: x + 1, y: y + d + 1, w: w - 2, h: h - depth - 1 };
  ctx.fillStyle = face;
  rrect(ctx, f.x, f.y, f.w, f.h, radius - 1);
  ctx.fill();
  return f;
}

/** An LCD window: the display colour in its 2px bezel. */
export function paintLcd(ctx, x, y, w, h, radius = 6) {
  rrect(ctx, x, y, w, h, radius);
  ctx.fillStyle = C.LCD;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = C.LCD_EDGE;
  ctx.stroke();
}

/** Draw text in a box with Qt-style alignment. al: "l" | "c" | "r"; valign middle. */
export function textIn(ctx, text, x, y, w, h, al = "l") {
  ctx.textBaseline = "middle";
  ctx.textAlign = al === "l" ? "left" : al === "r" ? "right" : "center";
  const tx = al === "l" ? x : al === "r" ? x + w : x + w / 2;
  ctx.fillText(text, tx, y + h / 2 + 0.5);
}

export function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

export function dot(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** Repaint a widget whenever its box changes size. */
export function onResize(el, fn) {
  let w = -1, h = -1;
  const ro = new ResizeObserver(() => {
    if (el.clientWidth !== w || el.clientHeight !== h) {
      w = el.clientWidth;
      h = el.clientHeight;
      fn();
    }
  });
  ro.observe(el);
  return ro;
}

/** A requestAnimationFrame loop that stops itself when step() returns false. */
export function animator(step) {
  let id = 0, last = 0;
  const tick = (t) => {
    const dt = Math.min((t - last) / 1000, 0.05);
    last = t;
    if (step(dt, t) === false) {
      id = 0;
      return;
    }
    id = requestAnimationFrame(tick);
  };
  return {
    kick() {
      if (!id) {
        last = performance.now();
        id = requestAnimationFrame(tick);
      }
    },
    stop() {
      if (id) cancelAnimationFrame(id);
      id = 0;
    },
    get running() { return !!id; },
  };
}
