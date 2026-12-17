// Port of class SettingsPage + ThemeSwatch + ColorWheel + ColorDot, plus the web-only
// cards: account & sync, and import / export (desktop database or a JSON file).
import {
  C, THEMES, DEFAULT_THEME, DEFAULT_SIZE, PRESET_COLORS, FONT_CANDIDATES, UI_FONT_CANDIDATES, BUNDLED_UI_FONT,
  BUNDLED_TYPE_FONT, OLD_TYPE_FONT, themeColors, readable, mix, rgbToHex, plural,
} from "../core.js";
import { h, key, Combo, confirmDialog, LcdStrip, iconKey, silk } from "../ui.js";
import { fitCanvas, paintCap, rrect, uiFont, textIn, onResize } from "../draw.js";

const BUNDLED = new Set([BUNDLED_UI_FONT, BUNDLED_TYPE_FONT, OLD_TYPE_FONT]);

/** Is a system font installed? (bundled fonts always are) */
function installed(family) {
  if (BUNDLED.has(family)) return true;
  const ctx = document.createElement("canvas").getContext("2d");
  const s = "mmmmmmmmmmlli1WQ@#";
  return ["monospace", "serif", "sans-serif"].some((base) => {
    ctx.font = `40px ${base}`;
    const w0 = ctx.measureText(s).width;
    ctx.font = `40px '${family}', ${base}`;
    return ctx.measureText(s).width !== w0;
  });
}

// ------------------------------------------------------------ toggles / slider
function toggle(text, checked, onChange) {
  const input = h("input", { type: "checkbox" });
  input.checked = checked;
  input.addEventListener("change", () => onChange(input.checked));
  const el = h("label.toggle", input, h("span.box"), h("span", text));
  return { el, input };
}

function slider(min, max, value, onInput) {
  const el = h("input.slider", { type: "range", min, max, step: 1 });
  el.value = value;
  const fill = () => el.style.setProperty("--p", `${((el.value - min) / (max - min)) * 100}%`);
  el.addEventListener("input", () => { fill(); onInput(+el.value); });
  fill();
  el.setValue = (v) => { el.value = v; fill(); };
  return el;
}

// ------------------------------------------------------------ ThemeSwatch
/** A small picture of the theme as a keyboard: case, keycaps (accent first), LCD and paper. */
class ThemeSwatch {
  constructor(name, onPick) {
    this.name = name;
    this.selected = false;
    this.hover = false;
    this.el = h("button.swatch", { type: "button", title: `Use the ${name} theme`, "aria-label": `${name} theme` });
    this.cv = h("canvas");
    this.el.append(this.cv);
    this.el.addEventListener("click", () => onPick(name));
    this.el.addEventListener("mouseenter", () => { this.hover = true; this.paint(); });
    this.el.addEventListener("mouseleave", () => { this.hover = false; this.paint(); });
    onResize(this.el, () => this.paint());
  }

  paint() {
    const W = this.el.clientWidth;
    if (!W) return;
    const { ctx } = fitCanvas(this.cv, W, 132);
    const c = themeColors(THEMES[this.name]);
    const o = { x: 1.5, y: 1.5, w: W - 3, h: 129 };
    if (this.selected || this.hover) {
      ctx.strokeStyle = this.selected ? C.TEXT : mix(C.PANEL, C.TEXT, 0.35);
      ctx.lineWidth = 2;
      rrect(ctx, o.x, o.y, o.w, o.h, 10); ctx.stroke();
    }
    const r = { x: o.x + 4, y: o.y + 4, w: o.w - 8, h: o.h - 8 };
    ctx.fillStyle = c.case;
    rrect(ctx, r.x, r.y, r.w, r.h, 7); ctx.fill();
    const x0 = r.x + 10, y = r.y + 10;
    let x = x0;
    [30, 24, 24, 24].forEach((w, i) => {
      if (x + w > r.x + r.w - 10) return;
      const [face, edge] = i === 0 ? [c.accent, c.accent_edge] : [c.cap, c.cap_edge];
      paintCap(ctx, x, y, w, 17, face, edge, 0, 3.5, 3);
      x += w + 5;
    });
    const lcd = { x: x0, y: y + 25, w: r.w - 20, h: 20 };
    rrect(ctx, lcd.x, lcd.y, lcd.w, lcd.h, 3);
    ctx.fillStyle = c.lcd; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = c.lcd_edge; ctx.stroke();
    ctx.fillStyle = c.lcd_text;
    [18, 12, 16].forEach((w, k) => ctx.fillRect(lcd.x + 7 + (k * (lcd.w - 30)) / 2.4, lcd.y + lcd.h / 2 - 3, w, 6));
    const paper = { x: x0, y: y + 51, w: r.w - 20, h: 20 };
    ctx.fillStyle = c.paper;
    rrect(ctx, paper.x, paper.y, paper.w, paper.h, 3); ctx.fill();
    const typed = readable(c.accent, c.paper, c.ink, 3.0);
    let xx = paper.x + 7;
    for (const [w, col] of [[22, typed], [14, typed], [24, c.muted], [18, c.muted], [26, c.muted]]) {
      if (xx + w > paper.x + paper.w - 7) break;
      ctx.fillStyle = col;
      rrect(ctx, xx, paper.y + paper.h / 2 - 2.5, w, 5, 2); ctx.fill();
      if (col === typed && w === 14) {
        ctx.fillStyle = c.accent;
        ctx.fillRect(xx + w + 2, paper.y + paper.h / 2 - 6, 2, 12);
      }
      xx += w + 6;
    }
    ctx.font = uiFont(13, 600);
    ctx.fillStyle = c.case_text;
    textIn(ctx, this.name, x0, r.y + r.h - 28, r.w - 20, 22, "l");
  }
}

// ------------------------------------------------------------ ColorWheel
function hexToHsv(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let hh = -1;
  if (d) {
    if (mx === r) hh = ((g - b) / d) % 6;
    else if (mx === g) hh = (b - r) / d + 2;
    else hh = (r - g) / d + 4;
    hh = ((hh / 6) % 1 + 1) % 1;
  }
  return [hh, mx ? d / mx : 0, mx];
}

function hsvToHex(hh, s, v) {
  const i = Math.floor(hh * 6), f = hh * 6 - i;
  const p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  const [r, g, b] = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6];
  return rgbToHex(Math.round(r * 255), Math.round(g * 255), Math.round(b * 255));
}

class ColorWheel {
  constructor(color, { onChange, onCommit }) {
    this.el = h("canvas.wheel", { "aria-label": "Accent colour wheel", role: "slider" });
    this.h = 0.12; this.s = 1; this.v = 1;
    this.drag = null;
    this.cb = { onChange, onCommit };
    this.set(color);
    this.el.addEventListener("pointerdown", (e) => {
      this.drag = this._hit(e);
      if (this.drag) { this.el.setPointerCapture(e.pointerId); this._apply(e); }
    });
    this.el.addEventListener("pointermove", (e) => {
      if (this.drag) this._apply(e);
      else this.el.style.cursor = this._hit(e) ? "pointer" : "default";
    });
    this.el.addEventListener("pointerup", () => {
      if (this.drag) { this.drag = null; this.cb.onCommit(this.color()); }
    });
  }

  set(hex) {
    const [hh, s, v] = hexToHsv(hex);
    if (hh >= 0) this.h = hh;
    this.s = s; this.v = v;
    this.paint();
  }

  color() { return hsvToHex(Math.min(this.h, 0.9999), this.s, this.v); }

  _geom() {
    const c = 92, outer = 92 - 4, inner = outer - 18, half = inner * 0.70;
    return { c, outer, inner, rect: { x: c - half, y: c - half, w: 2 * half, h: 2 * half } };
  }

  paint() {
    const { ctx } = fitCanvas(this.el, 184, 184);
    const { c, outer, rect } = this._geom();
    const mid = outer - 9;
    const grad = ctx.createConicGradient(0, c, c);       // canvas goes clockwise; Qt's hue goes anticlockwise
    for (let i = 0; i <= 12; i++) grad.addColorStop(i / 12, hsvToHex(((12 - i) / 12) % 1, 1, 1));
    ctx.strokeStyle = grad; ctx.lineWidth = 18;
    ctx.beginPath(); ctx.arc(c, c, mid, 0, 7); ctx.stroke();
    ctx.save();
    rrect(ctx, rect.x, rect.y, rect.w, rect.h, 8); ctx.clip();
    const hue = hsvToHex(Math.min(this.h, 0.9999), 1, 1);
    let g = ctx.createLinearGradient(rect.x, 0, rect.x + rect.w, 0);
    g.addColorStop(0, "#ffffff"); g.addColorStop(1, hue);
    ctx.fillStyle = g; ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    g = ctx.createLinearGradient(0, rect.y, 0, rect.y + rect.h);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,1)");
    ctx.fillStyle = g; ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.restore();
    const a = this.h * 2 * Math.PI;
    const hx = c + mid * Math.cos(a), hy = c - mid * Math.sin(a);
    ctx.lineWidth = 2.5; ctx.strokeStyle = "#ffffff"; ctx.fillStyle = hue;
    ctx.beginPath(); ctx.arc(hx, hy, 9, 0, 7); ctx.fill(); ctx.stroke();
    const sx = rect.x + this.s * rect.w, sy = rect.y + (1 - this.v) * rect.h;
    ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,0.63)";
    ctx.beginPath(); ctx.arc(sx, sy, 7, 0, 7); ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = "#ffffff"; ctx.fillStyle = this.color();
    ctx.beginPath(); ctx.arc(sx, sy, 7, 0, 7); ctx.fill(); ctx.stroke();
  }

  _pos(e) {
    const r = this.el.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  _hit(e) {
    const [x, y] = this._pos(e);
    const { c, outer, inner, rect } = this._geom();
    const d = Math.hypot(x - c, y - c);
    if (d >= inner - 2 && d <= outer + 4) return "hue";
    if (x >= rect.x - 6 && x <= rect.x + rect.w + 6 && y >= rect.y - 6 && y <= rect.y + rect.h + 6) return "sv";
    return null;
  }

  _apply(e) {
    const [x, y] = this._pos(e);
    const { c, rect } = this._geom();
    if (this.drag === "hue") this.h = (((Math.atan2(-(y - c), x - c) / (2 * Math.PI)) % 1) + 1) % 1;
    else if (this.drag === "sv") {
      this.s = Math.min(1, Math.max(0, (x - rect.x) / rect.w));
      this.v = Math.min(1, Math.max(0, 1 - (y - rect.y) / rect.h));
    }
    this.paint();
    this.cb.onChange(this.color());
  }
}

// ------------------------------------------------------------ the page
export class SettingsPage {
  constructor(app) {
    this.app = app;
    const p = app.prefs;
    this.fonts = FONT_CANDIDATES.filter(installed);
    this.uiFonts = UI_FONT_CANDIDATES.filter(installed);

    // --- profile
    this.nameEdit = h("input.field", { type: "text", placeholder: "Your name (shown in the greeting)", maxlength: 40, "aria-label": "Name" });
    this.nameEdit.value = p.name;
    this.nameEdit.addEventListener("input", () => { p.name = this.nameEdit.value; p.save(); app.refreshAll(); });
    this.goalLbl = h("span.sliderlbl", `${p.goal} tests / day`);
    this.goal = slider(1, 30, p.goal, (v) => { p.goal = v; p.save(); this.goalLbl.textContent = `${v} tests / day`; app.refreshAll(); });
    this.goal.setAttribute("aria-label", "Daily goal");
    this.live = toggle("Show live WPM while typing", p.live, (on) => { p.live = on; p.save(); app.refreshAll(); });
    this.ghost = toggle("Show a ghost caret that races your personal best", p.ghost, (on) => { p.ghost = on; p.save(); });
    this.mascotChk = toggle("Show Tippo, the cat that wanders around the app", p.mascot, (on) => {
      p.mascot = on; p.save(); app.mascot?.setEnabled(on);
    });
    const profile = h("div.card.panelcard",
      h("div.paneltitle", "Profile"),
      h("div.formrow", h("span.formlbl", "Name"), this.nameEdit),
      h("div.formrow", h("span.formlbl", "Daily goal"), this.goal, this.goalLbl),
      this.live.el, this.ghost.el, this.mascotChk.el);

    // --- themes
    this.swatches = Object.keys(THEMES).map((n) => new ThemeSwatch(n, (name) => this.pickTheme(name)));
    const themes = h("div.card.panelcard", h("div.paneltitle", "Theme"), h("div.swatches", this.swatches.map((s) => s.el)));

    // --- accent
    this.wheel = new ColorWheel(p.accent, {
      onChange: (c) => { this.hexLbl.textContent = c.toUpperCase(); this.updatePreview(c); },
      onCommit: (c) => this.setAccent(c),
    });
    this.hexLbl = h("span.hexlbl", p.accent.toUpperCase());
    this.accSample = h("span.accsample", "Restart");
    this.dots = PRESET_COLORS.map((col) => {
      const d = h("button.colordot", { type: "button", title: col.toUpperCase(), "aria-label": `Accent ${col}` }, h("i", { style: { background: col } }));
      d.addEventListener("click", () => this.setAccent(col));
      d.dataset.color = col;
      return d;
    });
    const accent = h("div.card.panelcard",
      h("div.paneltitle", "Accent key color"),
      h("div.accentrow", this.wheel.el,
        h("div.accside", h("div.cardtitle", "Presets"), h("div.dots", this.dots),
          h("div.cardtitle.curlbl", "Current"), h("div.currow", this.accSample, this.hexLbl))));

    // --- fonts
    this.uiCombo = new Combo((v) => { p.ui_font = v; p.save(); app.applyTheme(); });
    this.fontCombo = new Combo((v) => { p.font = v; p.save(); this.updatePreview(p.accent); app.applyFont(); });
    this.sizeLbl = h("span.sliderlbl.sizelbl", `${p.size} px`);
    this.size = slider(20, 48, p.size, (v) => { p.size = v; p.save(); this.sizeLbl.textContent = `${v} px`; this.updatePreview(p.accent); app.applyFont(); });
    this.size.setAttribute("aria-label", "Text size");
    this.preview = h("div.preview", "The quick brown fox jumps over the lazy dog. 0123456789");
    const fonts = h("div.card.panelcard.fontcard",
      h("div.paneltitle", "Fonts"),
      h("div.cardtitle", "App font"), this.uiCombo.el,
      h("div.cardtitle.gap", "Typing font"), this.fontCombo.el,
      h("div.cardtitle.gap", "Text size"), h("div.formrow", this.size, this.sizeLbl),
      h("div.cardtitle.gap", "Preview"), this.preview);

    // --- custom word list
    this.wordCount = h("span.tag");
    this.custom = h("textarea.field.customlist", { placeholder: "For example:  ali  adeen  hannan", "aria-label": "Custom word list" });
    this.custom.value = p.custom;
    this.custom.addEventListener("input", () => { p.custom = this.custom.value; p.save(); this.updateWordCount(); });
    const custom = h("div.card.panelcard",
      h("div.headrow.small", h("div.paneltitle", "Custom word list"), h("div.grow"), this.wordCount),
      h("div.cardtitle", "Used when the word source on the Test tab is set to \"Custom list\". Separate words with spaces, commas or new lines."),
      this.custom,
      h("div.btnrow.right", key("Clear", "", () => { this.custom.value = ""; this.custom.dispatchEvent(new Event("input")); })));

    // --- account & sync (web only)
    this.account = h("div.card.panelcard.account");
    // --- import / export (web only)
    this.dbInput = h("input", { type: "file", accept: ".db,.sqlite,.sqlite3,application/octet-stream", hidden: true });
    this.jsonInput = h("input", { type: "file", accept: ".json,application/json", hidden: true });
    this.dbInput.addEventListener("change", () => this.importFile(this.dbInput, "db"));
    this.jsonInput.addEventListener("change", () => this.importFile(this.jsonInput, "json"));
    this.importLcd = new LcdStrip([["file", "in the file"], ["new", "new"], ["have", "already here"], ["state", "status"]],
      { value: 22, caption: 11, pad: [16, 8], cls: "importlcd" });
    this.importLcd.el.hidden = true;
    this.importMsg = h("div.cardtitle.importmsg", { "aria-live": "polite" });
    const transfer = h("div.card.panelcard.transfer",
      h("div.paneltitle", "Import and export"),
      h("div.xfergrid",
        h("div.xfer", silk("From the desktop app"),
          iconKey("db", "Import tests.db...", "", () => this.dbInput.click()),
          h("div.cardtitle", "It's in ", h("code", "%APPDATA%\\TypeTracker"), ". Paste that into the file window's address bar.")),
        h("div.xfer", silk("Backup"),
          h("div.btnrow", iconKey("download", "Export as JSON", "", () => this.exportJson()),
            iconKey("upload", "Import JSON...", "", () => this.jsonInput.click())),
          h("div.cardtitle", "Importing the same file twice never adds anything twice."))),
      this.importLcd.el, this.importMsg, this.dbInput, this.jsonInput);

    // --- data (fresh start)
    this.wipeBtn = iconKey("trash", "Delete all tests...", "danger", () => this.confirmWipe());
    const data = h("div.card.panelcard",
      h("div.datarow", h("div.datatext", h("div.titlerow", h("div.paneltitle", "Data"), silk("Can't be undone", "warn")),
        h("div.cardtitle", "Delete every test and every keyboard stat to start completely fresh. Your name, theme and other settings are kept.")),
      this.wipeBtn));

    const reset = key("Reset look to defaults", "", () => this.resetDefaults());
    this.el = h("section.page", { "data-page": "settings" },
      h("div.pagein", h("h1.pagetitle", "Settings"), profile, themes, h("div.cols", accent, fonts), custom,
        this.account, transfer, data, h("div.btnrow.right", reset)));
    this.sync();
    this.updateWordCount();
    app.cloud.onStatus(() => this.renderAccount());
    this.renderAccount();
  }

  onShow() {
    for (const s of this.swatches) s.paint();
    this.wheel.paint();
  }

  /** Make every control show the saved choices (after a theme change or a cloud sync). */
  sync() {
    const p = this.app.prefs;
    this.wheel.set(p.accent);
    this.hexLbl.textContent = p.accent.toUpperCase();
    const fonts = this.fonts.includes(p.font) ? this.fonts : [p.font, ...this.fonts];
    const uiFonts = this.uiFonts.includes(p.ui_font) ? this.uiFonts : [p.ui_font, ...this.uiFonts];
    this.fontCombo.setItems(fonts.map((f) => [f, f]), p.font);
    this.uiCombo.setItems(uiFonts.map((f) => [f, f]), p.ui_font);
    this.updatePreview(p.accent);
    for (const s of this.swatches) { s.selected = s.name === p.theme; s.paint(); }
    for (const d of this.dots) d.classList.toggle("on", d.dataset.color.toLowerCase() === C.ACCENT.toLowerCase());
    if (document.activeElement !== this.nameEdit) this.nameEdit.value = p.name;
    if (document.activeElement !== this.custom) this.custom.value = p.custom;
    this.goal.setValue(p.goal); this.goalLbl.textContent = `${p.goal} tests / day`;
    this.size.setValue(p.size); this.sizeLbl.textContent = `${p.size} px`;
    this.live.input.checked = p.live; this.ghost.input.checked = p.ghost; this.mascotChk.input.checked = p.mascot;
    this.updateWordCount();
  }

  updatePreview(accent) {
    const p = this.app.prefs;
    const tc = themeColors(THEMES[p.theme] || THEMES[DEFAULT_THEME], accent);
    Object.assign(this.accSample.style, { background: accent, color: tc.accent_text, borderColor: tc.accent_edge });
    Object.assign(this.preview.style, { fontFamily: `'${p.font}', 'Courier Prime', monospace`, fontSize: `${p.size}px` });
  }

  updateWordCount() {
    const n = this.app.prefs.custom.replace(/,/g, " ").split(/\s+/).filter(Boolean).length;
    this.wordCount.textContent = plural(n, "word") + (n < 2 ? "  •  need at least 2" : "");
  }

  pickTheme(name) {
    const p = this.app.prefs, t = THEMES[name];
    p.theme = name;
    p.accent = t.accent;
    if (t.font && this.fonts.includes(t.font)) p.font = t.font;
    p.save();
    this.app.applyTheme();
  }

  setAccent(hex) {
    this.app.prefs.accent = hex;
    this.app.prefs.save();
    this.app.applyTheme();
  }

  resetDefaults() {
    const p = this.app.prefs;
    p.size = DEFAULT_SIZE;
    p.ui_font = BUNDLED_UI_FONT;
    this.pickTheme(DEFAULT_THEME);
  }

  async confirmWipe() {
    if (await confirmDialog("Delete all tests?",
      "Every test and every keyboard stat will be permanently deleted. Your name, theme and other settings are kept.\n\nThis cannot be undone.",
      "Delete all")) {
      await this.app.cloud.wipe();
      this.app.pages.test.reset();
      this.app.refreshAll();
    }
  }

  refreshData() {
    this.wipeBtn.disabled = false;
  }

  // ------------------------------------------------------------ account
  renderAccount() {
    const cloud = this.app.cloud, s = cloud.status();
    const n = this.app.store?.all().length ?? 0;
    const led = (cls) => h(`span.syncled.${cls}`);
    const head = (label, cls) => h("div.titlerow", h("div.paneltitle", "Account and sync"), h("div.grow"), silk(label), led(cls));
    const lcd = (cells, vals) => {
      const l = new LcdStrip(cells, { value: 22, caption: 11, pad: [16, 8], cls: "acctlcd" });
      for (const [k, v] of Object.entries(vals)) l.set(k, v);
      return l.el;
    };
    const kids = [];
    if (s.mode === "off") {
      kids.push(head("Local only", "off"),
        h("div.cardtitle", "Cloud sync is not set up for this copy of the app, so your tests stay in this browser only."));
    } else if (!s.user) {
      const msg = h("div.cardtitle.acctmsg", { "aria-live": "polite" });
      this.accountMsg = msg;
      const tryIt = (fn) => async () => { try { await fn(); } catch (e) { msg.textContent = cloud.explain(e); } };
      const email = h("input.field", { type: "email", placeholder: "you@example.com", "aria-label": "Email address", autocomplete: "email",
        value: this.emailInput?.value || "" });
      this.emailInput = email;
      const send = iconKey("mail", "Email me a link", "", async () => {
        send.disabled = true;
        msg.textContent = "Sending...";
        try {
          await cloud.sendEmailLink(email.value.trim());
          msg.textContent = `Check ${email.value.trim()} for a sign-in link. Open it in this browser.`;
        } catch (e) {
          msg.textContent = cloud.explain(e);
        }
        send.disabled = false;
      });
      email.addEventListener("keydown", (e) => { if (e.key === "Enter") send.click(); });
      kids.push(head(s.pendingLink ? "Signing in" : "Local only", s.pendingLink ? "busy" : "off"),
        lcd([["state", "status"], ["here", "on this device"], ["cloud", "cloud copy"]],
          { state: s.pendingLink ? "SIGNING IN" : "LOCAL ONLY", here: plural(n, "test"), cloud: "OFF" }),
        h("div.cardtitle", "Sign in to keep your tests in the cloud and use them on any computer. Tests already in this browser move into your account."),
        h("div.btnrow", iconKey("google", "Sign in with Google", "", tryIt(() => cloud.signInGoogle())),
          iconKey("github", "Sign in with GitHub", "", tryIt(() => cloud.signInGithub()))),
        h("div.orrow", silk("Or get a link by email")),
        h("div.formrow", email, send), msg);
    } else {
      const st = !s.online ? ["Offline", "off", `${s.pending} WAITING`]
        : s.pending ? ["Syncing", "busy", `SYNCING ${s.pending}`]
          : s.error ? ["Problem", "err", "ERROR"] : ["Synced", "ok", "ALL SYNCED"];
      const last = s.lastSync ? new Date(s.lastSync) : null;
      const when = !last ? "—" : last.toDateString() === new Date().toDateString()
        ? last.toTimeString().slice(0, 5) : last.toLocaleDateString(undefined, { day: "2-digit", month: "short" });
      const who = s.user.email || s.user.displayName || "your account";
      const kidsLcd = lcd([["who", "signed in as"], ["sync", "sync"], ["last", "last sync"], ["tests", "tests"]],
        { who, sync: st[2], last: when, tests: String(n) });
      kidsLcd.querySelector('[data-key="who"]').title = who;
      kids.push(head(st[0], st[1]), kidsLcd,
        s.error ? h("div.cardtitle.err", s.error) : "",
        h("div.btnrow", iconKey("sync", "Sync now", "", () => cloud.syncNow(), s.online ? {} : { disabled: true }),
          iconKey("signout", "Sign out", "", () => cloud.signOut())));
    }
    this.account.replaceChildren(...kids.filter(Boolean));
  }

  focusAccount() {
    this.account.scrollIntoView({ block: "center" });
  }

  focusEmail() {
    this.focusAccount();
    this.emailInput?.focus();
  }

  accountNote(text) {
    this.focusAccount();
    if (this.accountMsg?.isConnected) this.accountMsg.textContent = text;
  }

  // ------------------------------------------------------------ import / export
  async importFile(input, kind) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const lcd = this.importLcd;
    lcd.el.hidden = false;
    for (const k of ["file", "new", "have"]) lcd.set(k, "–");
    lcd.set("state", "READING");
    this.importMsg.textContent = file.name;
    try {
      const { readDesktopDb, readJson } = await import("../importer.js");
      const tests = kind === "db" ? await readDesktopDb(file) : await readJson(file);
      lcd.set("file", String(tests.length));
      const r = await this.app.cloud.importTests(tests, (done, total) => lcd.set("state", `SAVING ${done}/${total}`));
      lcd.set("new", String(r.added));
      lcd.set("have", String(r.total - r.added));
      lcd.set("state", r.queued ? "QUEUED" : "DONE");
      this.importMsg.textContent = `${file.name}: ${r.total} in the file, ${r.added} new, ${r.total - r.added} already here.`
        + (r.queued ? " They upload when you're signed in and online." : "");
      this.app.pages.test.reset();
      this.app.refreshAll();
      this.renderAccount();
    } catch (e) {
      console.error(e);
      lcd.set("state", "FAILED");
      this.importMsg.textContent = `Couldn't import that file: ${e.message || e}`;
    }
  }

  async exportJson() {
    const { exportJson } = await import("../importer.js");
    const blob = exportJson(this.app.store);
    const a = h("a", { href: URL.createObjectURL(blob), download: `typetracker-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
}
