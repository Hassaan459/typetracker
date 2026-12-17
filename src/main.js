// The app shell: port of MainWindow. Top bar (logo + five keycap tabs), the pages, and
// the wiring between them, the local store, the cloud sync and the mascot.
import { C, BUNDLED_UI_FONT, BUNDLED_TYPE_FONT, BUNDLED_LCD_FONT, todayIso, streakInfo, weakestKeys, keyScores } from "./core.js";
import { Prefs } from "./prefs.js";
import { applyTheme } from "./theme.js";
import { Store } from "./store.js";
import { h, openMenu } from "./ui.js";
import { TestPage } from "./pages/test.js";
import { HistoryPage } from "./pages/history.js";
import { StatsPage } from "./pages/stats.js";
import { KeyboardPage } from "./pages/keyboard.js";
import { SettingsPage } from "./pages/settings.js";
import { Cloud } from "./cloud.js";
import { Mascot } from "./mascot.js";

// nav_pixmap(): every icon drawn centred on (9, 9) in a 16 px box, 1.6 px round pen
const ICONS = {
  account: '<circle cx="8" cy="5.3" r="2.8"/><path d="M2.6 14.4c.7-2.9 2.9-4.4 5.4-4.4s4.7 1.5 5.4 4.4"/>',
  test: '<rect x="1.5" y="4" width="13" height="8" rx="2.5"/><path d="M5 7.8h0M9 7.8h0M13 7.8h0M6 11.5h6"/>',
  history: '<circle cx="9" cy="9" r="7"/><path d="M9 9V5M9 9l3 1.6"/>',
  stats: '<path stroke-width="2.5" d="M4 14V9.5M9 14V4M14 14V7"/>',
  keys: [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) =>
    `<rect x="${2 + c * 5.2}" y="${2 + r * 5.2}" width="3.6" height="3.6" rx="1"/>`)).join(""),
  settings: '<circle cx="9" cy="9" r="2.6"/><circle cx="9" cy="9" r="5.4"/>' + Array.from({ length: 8 }, (_, k) => {
    const a = (k * Math.PI) / 4;
    const p = (r) => `${(9 + r * Math.cos(a)).toFixed(2)} ${(9 + r * Math.sin(a)).toFixed(2)}`;
    return `<path d="M${p(5.4)}L${p(7.6)}"/>`;
  }).join(""),
};
const NAV = [["Test", "test"], ["History", "history"], ["Stats", "stats"], ["Keyboard", "keys"], ["Settings", "settings"]];

class App {
  constructor() {
    this.prefs = new Prefs();
    this.page = "test";
    this.store = null;
  }

  async start() {
    applyTheme(this.prefs);
    await Promise.all([`600 14px '${BUNDLED_UI_FONT}'`, `400 14px '${BUNDLED_UI_FONT}'`, `700 14px '${BUNDLED_UI_FONT}'`,
      `500 14px '${BUNDLED_UI_FONT}'`, `400 30px '${BUNDLED_TYPE_FONT}'`, `700 15px '${BUNDLED_TYPE_FONT}'`,
      `400 30px '${BUNDLED_LCD_FONT}'`].map((f) => document.fonts.load(f).catch(() => null)));

    this.cloud = new Cloud(this);
    const ns = await this.cloud.init();          // "guest" or the signed-in uid
    this.store = await new Store(ns).open();
    this.build();
    this.store.onChange(() => { this.scheduleRefresh(); this.cloud.kick(); });
    this.cloud.attach(this.store);
    this.prefs.onSave(() => this.cloud.pushPrefs());
    this.refreshAll();
    this.setPage("test");
    this.mascot = new Mascot(this);
    this.mascot.setEnabled(this.prefs.mascot);
    setTimeout(() => this.mascot.greet(), 900);
    document.documentElement.classList.add("ready");
  }

  /** Switch to another account's local data (sign in / out). */
  async switchStore(ns) {
    if (this.store && this.store.ns === ns) return this.store;
    this.store?.close();
    this.store = await new Store(ns).open();
    this.store.onChange(() => { this.scheduleRefresh(); this.cloud.kick(); });
    await this.cloud.attach(this.store);
    this.pages.test.reset();
    this.refreshAll();
    return this.store;
  }

  build() {
    this.logo = h("div.logo", { html: `<b>type</b><span>tracker</span>` });
    this.navBtns = {};
    const nav = h("nav.nav", { "aria-label": "Pages" });
    const pageOf = { test: "test", history: "history", stats: "stats", keys: "keyboard", settings: "settings" };
    for (const [label, kind] of NAV) {
      const b = h("button.key.navkey", { type: "button", tabindex: "-1", "data-page": pageOf[kind] },
        h("span.navicon", { html: `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[kind]}</svg>` }),
        h("span", label));
      b.addEventListener("mousedown", (e) => e.preventDefault());
      b.addEventListener("click", () => this.setPage(pageOf[kind]));
      this.navBtns[pageOf[kind]] = b;
      nav.append(b);
    }
    // account key (web only): "Sign in" with a menu, or your name + a sync light once signed in
    this.acctLed = h("span.syncled");
    this.acctLbl = h("span.acctname", "Sign in");
    this.acctBtn = h("button.key.navkey.acctkey", { type: "button", tabindex: "-1", "aria-haspopup": "menu" },
      h("span.navicon", { html: `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS.account}</svg>` }),
      this.acctLbl, this.acctLed);
    this.acctBtn.addEventListener("mousedown", (e) => e.preventDefault());
    this.acctBtn.addEventListener("click", () => this.accountMenu());
    this.acctBtn.hidden = this.cloud.status().mode !== "on";
    nav.append(this.acctBtn);
    this.cloud.onStatus(() => this.updateAccountBtn());
    this.updateAccountBtn();
    this.topbar = h("header.topbar", h("div.bar", this.logo, h("div.grow"), nav));
    this.pages = {
      test: new TestPage(this),
      history: new HistoryPage(this),
      stats: new StatsPage(this),
      keyboard: new KeyboardPage(this),
      settings: new SettingsPage(this),
    };
    this.main = h("main.pages");
    for (const p of Object.values(this.pages)) this.main.append(p.el);
    document.getElementById("app").replaceChildren(h("div.shell", this.topbar, this.main));
    window.addEventListener("keydown", (e) => this.pages[this.page].onKey?.(e));
    this.applyFont();
  }

  updateAccountBtn() {
    const s = this.cloud.status();
    const u = s.user;
    const name = u ? (u.displayName?.split(" ")[0] || u.email?.split("@")[0] || "Account") : "Sign in";
    this.acctLbl.textContent = name;
    this.acctBtn.title = u ? `Signed in as ${u.email || u.displayName || "your account"}` : "Sign in to sync your tests";
    this.acctLed.hidden = !u;
    this.acctLed.className = `syncled ${!s.online ? "off" : s.pending ? "busy" : s.error ? "err" : "ok"}`;
  }

  accountMenu() {
    const cloud = this.cloud, s = cloud.status();
    const tryIt = (fn) => async () => {
      try { await fn(); } catch (e) {
        if (["auth/popup-closed-by-user", "auth/cancelled-popup-request"].includes(e?.code)) return;
        this.setPage("settings");
        this.pages.settings.accountNote(cloud.explain(e));
      }
    };
    if (!s.user) {
      openMenu(this.acctBtn, [
        { label: "Sign in with Google", onClick: tryIt(() => cloud.signInGoogle()) },
        { label: "Sign in with GitHub", onClick: tryIt(() => cloud.signInGithub()) },
        { label: "Email me a sign-in link...", onClick: () => { this.setPage("settings"); this.pages.settings.focusEmail(); } },
      ]);
      return;
    }
    const state = !s.online ? `Offline · ${s.pending} waiting` : s.pending ? `Syncing ${s.pending}...` : s.error ? "Sync problem" : "All synced";
    openMenu(this.acctBtn, [
      { label: s.user.email || s.user.displayName || "Signed in", disabled: true },
      { label: state, disabled: true },
      { label: "Sync now", disabled: !s.online, onClick: () => cloud.syncNow() },
      { label: "Account settings", onClick: () => { this.setPage("settings"); this.pages.settings.focusAccount(); } },
      { label: "Sign out", onClick: tryIt(() => cloud.signOut()) },
    ]);
  }

  setPage(name) {
    if (this.pages[this.page] && this.page !== name) this.pages[this.page].onHide?.();
    this.page = name;
    for (const [n, p] of Object.entries(this.pages)) p.el.hidden = n !== name;
    for (const [n, b] of Object.entries(this.navBtns)) b.classList.toggle("on", n === name);
    window.scrollTo(0, 0);
    this.pages[name].onShow?.();
    this.mascot?.invalidate();
  }

  setFocusMode(on) {
    this.topbar.style.visibility = on ? "hidden" : "";
  }

  applyFont() {
    this.pages.test.restyle();
  }

  /** Theme, accent or app font changed: restyle everything in one go. */
  applyTheme() {
    applyTheme(this.prefs);
    this.pages.settings.sync();
    this.applyFont();
    this.refreshAll();
  }

  scheduleRefresh() {
    if (this._rq) return;
    this._rq = requestAnimationFrame(() => {
      this._rq = 0;
      this.refreshAll();
    });
  }

  refreshAll() {
    this.pages.test.refreshHeader();
    this.pages.history.refresh();
    this.pages.stats.refresh();
    this.pages.keyboard.refresh();
    this.pages.settings.refreshData?.();
  }

  // ---- what the cat needs to know (mascot_state / mascot_react / mascot_lines)
  testState() {
    const t = this.pages.test;
    if (t.finished) return "finished";
    return t.started ? "running" : "idle";
  }

  mascotReact() {
    const rows = this.store.all();
    if (!rows.length) return null;
    const last = rows[rows.length - 1];
    const prev = rows.slice(0, -1).map((r) => r.wpm);
    const w = last.wpm;
    if (!prev.length) return [`first test done: ${w.toFixed(0)} wpm. welcome aboard.`, "flip"];
    const same = rows.slice(0, -1).filter((r) => r.mode === last.mode).map((r) => r.wpm);
    if (same.length && w > Math.max(...same)) return [`new personal best. ${w.toFixed(0)} wpm.`, "flip"];
    const recent = prev.slice(-10);
    const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
    if (w >= avg + 3) return [`${w.toFixed(0)} wpm, well above your average.`, "flip"];
    if (w >= avg - 3) return [`${w.toFixed(0)} wpm, right on your usual pace.`, "hop"];
    return ["slower one. happens. go again.", "hop"];
  }

  mascotLines() {
    const rows = this.store.all();
    const today = todayIso();
    const cnt = rows.filter((r) => r.ts.startsWith(today)).length;
    const goal = Math.max(1, this.prefs.goal);
    const out = [cnt === 0 ? "no tests yet today. a quick one?" : cnt < goal ? `${cnt} of ${goal} tests done today.`
      : "daily goal done. anything extra is a bonus."];
    const [cur] = streakInfo(rows);
    if (cur >= 2) out.push(`${cur} days in a row. don't break it.`);
    const weak = weakestKeys(keyScores(this.store.keyTotals()), 3);
    if (weak.length) out.push(`your trickiest keys lately: ${weak.map((c) => c.toUpperCase()).join(", ")}. try weak keys practice.`);
    return out;
  }

  practiceWeak() {
    this.pages.test.onSource("Weak keys");
    this.setPage("test");
  }

  practiceTrouble() {
    this.pages.test.onSource("Trouble words");
    this.setPage("test");
  }
}

const app = new App();
window.__app = app;           // handy for debugging and the Playwright tests
app.start();
export { C };
