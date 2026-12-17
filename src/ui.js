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
