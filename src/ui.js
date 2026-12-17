// Small DOM building blocks that keep every page consistent (the "small UI builders"
// and shared widgets of the Python: LcdStrip, Segmented, ConfirmDialog, menus, ChartTip).

/** h("div.card#id", {attrs}, ...children) */
export function h(spec, attrs = {}, ...kids) {
  if (typeof attrs !== "object" || attrs instanceof Node || Array.isArray(attrs)) {
    kids.unshift(attrs);
    attrs = {};
  }
  const [, tag = "div", rest = ""] = spec.match(/^([a-z0-9]*)(.*)$/i);
  const el = document.createElement(tag || "div");
  for (const m of rest.matchAll(/([.#])([\w-]+)/g)) {
    if (m[1] === ".") el.classList.add(m[2]);
    else el.id = m[2];
  }
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k === "text") el.textContent = v;
    else if (k === "html") el.innerHTML = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

export const show = (el, on) => { el.hidden = !on; };
/** Hide but keep the space (setRetainSizeWhenHidden). */
export const veil = (el, on) => { el.style.visibility = on ? "hidden" : ""; };

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** A key that looks like a keycap. kind: "" | "accent" | "soft" | "danger" */
export function key(text, kind = "", onClick = null, attrs = {}) {
  const b = h(`button.key${kind ? "." + kind : ""}`, { type: "button", ...attrs }, text);
  if (onClick) b.addEventListener("click", onClick);
  return b;
}

export const kbd = (t) => h("span.kbd", t);

// 16px key-legend icons: line icons are stroked like the nav icons, brand marks are filled
const ICON = {
  mail: ["s", '<rect x="1.5" y="3.5" width="13" height="9" rx="1.5"/><path d="M2 4.5l6 4.5 6-4.5"/>'],
  sync: ["s", '<path d="M13.4 6.4A5.5 5.5 0 0 0 3.3 4.8M2.6 9.6a5.5 5.5 0 0 0 10.1 1.6"/><path d="M3 1.8v3.3h3.3M13 14.2v-3.3H9.7"/>'],
  signout: ["s", '<path d="M6 2.5H3.5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1H6M10.5 11l3-3-3-3M13.5 8H6"/>'],
  db: ["s", '<ellipse cx="8" cy="3.8" rx="5" ry="2"/><path d="M3 3.8v8.4c0 1.1 2.2 2 5 2s5-.9 5-2V3.8M3 8c0 1.1 2.2 2 5 2s5-.9 5-2"/>'],
  download: ["s", '<path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M2.5 13.5h11"/>'],
  upload: ["s", '<path d="M8 10V2M4.5 5.5 8 2l3.5 3.5M2.5 13.5h11"/>'],
  trash: ["s", '<path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4M6.8 6.5v4.5M9.2 6.5v4.5"/>'],
  google: ["f", '<path transform="scale(.6667)" d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z"/>'],
  github: ["f", '<path transform="scale(.6667)" d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/>'],
};

export function icon(name) {
  const [kind, body] = ICON[name];
  const attrs = kind === "f" ? 'fill="currentColor" stroke="none"'
    : 'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';
  return h("span.keyicon", { "aria-hidden": "true", html: `<svg viewBox="0 0 16 16" width="16" height="16" ${attrs}>${body}</svg>` });
}

/** A keycap with an icon legend in front of its text. */
export function iconKey(name, text, kind = "", onClick = null, attrs = {}) {
  const b = h(`button.key.iconkey${kind ? "." + kind : ""}`, { type: "button", ...attrs }, icon(name), h("span", text));
  if (onClick) b.addEventListener("click", onClick);
  return b;
}

/** Silk-screen label: small spaced capitals printed on the panel. */
export const silk = (t, cls = "") => h(`span.silk${cls ? "." + cls : ""}`, t);

// ---------------------------------------------------------------- LCD strip
/** An LCD display strip: a row of read-outs, caption over a big value.
 *  cells: [[key, caption], ...]. inline: caption and value on one line. */
export class LcdStrip {
  constructor(cells, { value = 34, caption = 12, pad = [18, 9], inline = false, cls = "" } = {}) {
    this.el = h(`div.lcd.lcdstrip${inline ? ".inline" : ""}${cls ? "." + cls : ""}`);
    this.el.style.setProperty("--v", `${value}px`);
    this.el.style.setProperty("--c", `${caption}px`);
    this.el.style.padding = `${pad[1]}px ${pad[0]}px`;
    this.cells = {};
    for (const [k, cap] of cells) {
      const c = h("div.cell", h("div.cap", cap), h("div.val", "–"));
      c.dataset.key = k;
      this.cells[k] = c;
      this.el.append(c);
    }
    this._align();
  }

  /** The first column reads from the left, the last from the right, the rest centred. */
  _align() {
    const vis = Object.values(this.cells).filter((c) => !c.hidden);
    vis.forEach((c, i) => {
      c.classList.toggle("first", i === 0);
      c.classList.toggle("last", i === vis.length - 1 && i > 0);
    });
  }

  set(k, text) {
    const v = this.cells[k].lastChild;
    if (v.textContent !== text) v.textContent = text;
  }

  caption(k, text) {
    this.cells[k].firstChild.textContent = text;
  }

  showCell(k, on) {
    this.cells[k].hidden = !on;
    this._align();
  }
}

// ---------------------------------------------------------------- segmented
/** A small group of keycaps, one always latched down. */
export class Segmented {
  constructor(items, onPick, cls = "") {
    this.el = h(`div.seg${cls ? "." + cls : ""}`);
    this.btns = {};
    this.cur = items[0];
    this.onPick = onPick;
    for (const t of items) {
      const b = h("button.key.segkey", { type: "button", tabindex: "-1" }, t);
      b.addEventListener("mousedown", (e) => e.preventDefault());
      b.addEventListener("click", () => this.pick(t));
      this.btns[t] = b;
      this.el.append(b);
    }
    this.btns[this.cur].classList.add("on");
  }

  pick(t, emit = true) {
    if (!(t in this.btns)) return;
    for (const [k, b] of Object.entries(this.btns)) b.classList.toggle("on", k === t);
    if (t !== this.cur) {
      this.cur = t;
      if (emit && this.onPick) this.onPick(t);
    }
  }

  set(t) {
    this.pick(t, false);
  }
}

// ---------------------------------------------------------------- menus
let openMenus = [];
function closeMenus(depth = 0) {
  while (openMenus.length > depth) {
    const m = openMenus.pop();
    m.el.remove();
    m.onClose?.();
  }
}
document.addEventListener("mousedown", (e) => {
  if (openMenus.length && !openMenus.some((m) => m.el.contains(e.target) || m.anchor?.contains(e.target))) closeMenus();
}, true);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && openMenus.length) {
    e.stopPropagation();
    e.preventDefault();
    closeMenus();
  }
}, true);
window.addEventListener("resize", () => closeMenus());
window.addEventListener("blur", () => closeMenus());

/** A popup menu (paper, cap-edge border). items: [{label, checked, disabled, title, sub:[...], onClick}] */
export function openMenu(anchor, items, { x, y, depth = 0, onClose } = {}) {
  closeMenus(depth);
  const el = h("div.menu", { role: "menu" });
  for (const it of items) {
    const row = h("div.menuitem", { role: "menuitem", title: it.title },
      h("span.tick", it.checked ? "" : ""), h("span.label", it.label), it.sub ? h("span.more") : null);
    if (it.checked) row.classList.add("checked");
    if (it.disabled) row.classList.add("disabled");
    row.addEventListener("mouseenter", () => {
      closeMenus(depth + 1);
      if (it.sub && !it.disabled) {
        const r = row.getBoundingClientRect();
        openMenu(row, it.sub, { x: r.right + 2, y: r.top - 6, depth: depth + 1 });
      }
    });
    row.addEventListener("click", (e) => {
      e.stopPropagation();
      if (it.disabled || it.sub) return;
      closeMenus();
      it.onClick?.();
    });
    el.append(row);
  }
  document.body.append(el);
  const r = anchor.getBoundingClientRect();
  let left = x ?? r.left, top = y ?? r.bottom + 2;
  const mw = el.offsetWidth, mh = el.offsetHeight;
  if (left + mw > innerWidth - 4) left = depth ? (anchor.getBoundingClientRect().left - mw - 2) : innerWidth - mw - 4;
  if (top + mh > innerHeight - 4) top = Math.max(4, innerHeight - mh - 4);
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
  openMenus.push({ el, anchor, onClose });
  return el;
}

// ---------------------------------------------------------------- dialog
/** Themed confirmation box. Resolves true if confirmed. Enter = the safe choice. */
export function confirmDialog(title, text, yesText = "Delete") {
  return new Promise((resolve) => {
    const prevFocus = document.activeElement;
    const cancel = key("Cancel", "", () => done(false));
    const yes = key(yesText, "danger", () => done(true));
    const box = h("div.dialog", { role: "alertdialog", "aria-modal": "true", "aria-label": title },
      h("div.dlgtop", h("div.dlgicon", "!"),
        h("div.dlgcol", h("div.dlgtitle", title), h("div.dlgtext", text))),
      h("div.dlgbtns", cancel, yes));
    const cover = h("div.dlgcover", box);
    function done(v) {
      document.removeEventListener("keydown", onKey, true);
      cover.remove();
      prevFocus?.focus?.();
      resolve(v);
    }
    function onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(false); }
      else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); done(document.activeElement === yes); }
      else if (e.key === "Tab") {
        e.preventDefault(); e.stopPropagation();
        (document.activeElement === cancel ? yes : cancel).focus();
      }
    }
    document.addEventListener("keydown", onKey, true);
    // drag it by any empty spot
    let drag = null;
    box.addEventListener("mousedown", (e) => {
      if (e.target.closest("button")) return;
      const r = box.getBoundingClientRect();
      drag = [e.clientX - r.left, e.clientY - r.top];
    });
    window.addEventListener("mousemove", (e) => {
      if (!drag) return;
      box.style.position = "fixed";
      box.style.left = `${e.clientX - drag[0]}px`;
      box.style.top = `${e.clientY - drag[1]}px`;
      box.style.margin = "0";
    });
    window.addEventListener("mouseup", () => { drag = null; });
    document.body.append(cover);
    cancel.focus();
  });
}

// ---------------------------------------------------------------- LCD tooltip
/** A floating LCD read-out (ChartTip / KeyTip / PopBox). */
export class PopBox {
  constructor(cls = "") {
    this.el = h(`div.popbox${cls ? "." + cls : ""}`, { role: "tooltip" });
    this.el.hidden = true;
    document.body.append(this.el);
  }

  hide() {
    this.el.hidden = true;
  }

  /** Next to the mouse pointer (ChartTip). */
  atCursor(cx, cy) {
    this.el.classList.remove("up", "down");
    this.el.hidden = false;
    const w = this.el.offsetWidth, hh = this.el.offsetHeight;
    let x = cx + 14, y = cy + 16;
    if (x + w > innerWidth - 4) x = cx - 14 - w;
    if (y + hh > innerHeight - 4) y = cy - 16 - hh;
    this.el.style.left = `${x}px`;
    this.el.style.top = `${y}px`;
  }

  /** Above a key, pointing at it (or below if there is no room). rect: client rect. */
  nearKey(r) {
    this.el.hidden = false;
    const w = this.el.offsetWidth, hh = this.el.offsetHeight, gap = 10;
    let x = r.left + r.width / 2 - w / 2, y = r.top - gap - hh;
    let below = false;
    if (y < 4) { y = r.bottom + gap; below = true; }
    x = Math.max(4, Math.min(x, innerWidth - w - 4));
    this.el.classList.toggle("down", !below);
    this.el.classList.toggle("up", below);
    const lim = w / 2 - 22;
    const dx = Math.max(-lim, Math.min(lim, r.left + r.width / 2 - (x + w / 2)));
    this.el.style.setProperty("--ax", `${w / 2 + dx}px`);
    this.el.style.left = `${x}px`;
    this.el.style.top = `${y}px`;
  }
}

export class ChartTip extends PopBox {
  constructor() {
    super("charttip");
  }

  lines(title, l2, l3) {
    this.el.replaceChildren(h("div.t1", title), h("div.t2", l2), h("div.t3", l3));
  }
}

// ---------------------------------------------------------------- combo box
/** A drop-down as a keycap with an arrow; the list is a menu on paper. */
export class Combo {
  constructor(onChange, cls = "") {
    this.items = [];             // [[label, value]]
    this.value = null;
    this.onChange = onChange;
    this.txt = h("span.opttxt");
    this.el = h(`button.key.combo${cls ? "." + cls : ""}`, { type: "button", "aria-haspopup": "listbox" }, this.txt, h("span.arrow"));
    this.el.addEventListener("click", () => this.open());
  }

  setItems(items, value) {
    this.items = items;
    this.value = items.some(([, v]) => v === value) ? value : items[0]?.[1] ?? null;
    this._label();
  }

  set(value) {
    this.value = value;
    this._label();
  }

  _label() {
    const it = this.items.find(([, v]) => v === this.value);
    this.txt.textContent = it ? it[0] : "";
    this.el.disabled = !this.items.length;
  }

  open() {
    if (!this.items.length) return;
    this.el.classList.add("sunk");
    const m = openMenu(this.el, this.items.map(([label, v]) => ({
      label, checked: v === this.value,
      onClick: () => { if (v !== this.value) { this.set(v); this.onChange?.(v); } },
    })), { onClose: () => this.el.classList.remove("sunk") });
    m.classList.add("combolist");
    m.style.minWidth = `${this.el.offsetWidth}px`;
    m.style.maxHeight = "320px";
    m.style.overflowY = "auto";
  }
}

// ---------------------------------------------------------------- LCD panel
/** A larger LCD made of rows of read-outs (caption, big value, optional small line under
 *  it), split by faint display rules: the instrument panel on the Stats page. */
export class LcdPanel {
  constructor(rows, subKeys = []) {
    this.el = h("div.lcd.lcdpanel");
    this.cells = {};
    rows.forEach((row, ri) => {
      if (ri) this.el.append(h("div.lcdrule"));
      const r = h("div.lcdrow");
      r.style.gridTemplateColumns = `repeat(${row.length}, 1fr)`;
      for (const [k, cap] of row) {
        const c = h("div.lcdcell", h("div.cap", cap), h("div.val", "\u2013"), subKeys.includes(k) ? h("div.sub", "") : null);
        this.cells[k] = c;
        r.append(c);
      }
      this.el.append(r);
    });
  }

  set(k, text, sub = null) {
    const c = this.cells[k];
    c.children[1].textContent = text;
    if (sub !== null && c.children[2]) c.children[2].textContent = sub;
  }
}
