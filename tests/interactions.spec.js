// Hover, press, drag, animation, tooltips, the ghost caret, celebrations, Tippo and Google sign-in.
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const PROJECT = "demo-typetracker";
const SEED = JSON.parse(fs.readFileSync(path.resolve("tests/fixtures/seed.json"), "utf8")).tests;
const SHOTS = path.resolve("screenshots");

async function openApp(page, prefs = {}, { seed = true } = {}) {
  await page.addInitScript((p) => {
    if (!sessionStorage.getItem("tt-init")) {
      sessionStorage.setItem("tt-init", "1");
      localStorage.setItem("typetracker.prefs", JSON.stringify({ name: "Sam", mascot: false, ...p }));
    }
  }, prefs);
  await page.goto("/");
  await page.waitForFunction(() => document.documentElement.classList.contains("ready"));
  if (seed) {
    await page.evaluate(async (tests) => {
      await window.__app.store.upsertMany(tests);
      window.__app.pages.test.reset();
      window.__app.refreshAll();
    }, SEED);
  }
}

const errors = [];
test.beforeEach(({ page }) => { page.on("pageerror", (e) => errors.push(e.message)); });
test.afterEach(() => { expect(errors.splice(0), "no uncaught page errors").toEqual([]); });

async function goto(page, name) {
  await page.locator(`.navkey[data-page="${name}"]`).click();
  await expect(page.locator(`section[data-page="${name}"]`)).toBeVisible();
}

/** Sweep the mouse across a canvas until a tooltip shows. */
async function sweepForTip(page, canvas, tipSel = ".charttip:visible") {
  const box = await canvas.boundingBox();
  for (let fy of [0.5, 0.35, 0.65, 0.2, 0.8]) {
    for (let fx = 0.05; fx <= 0.98; fx += 0.01) {
      await page.mouse.move(box.x + box.width * fx, box.y + box.height * fy);
      if (await page.locator(tipSel).count()) return true;
    }
  }
  return false;
}

/** Type the current test at full speed until the results show. */
async function typeTest(page, { mistakes = false } = {}) {
  await page.locator("canvas.typing").click();
  for (let i = 0; i < 200 && !(await page.locator(".result").isVisible()); i++) {
    const w = await page.evaluate(() => { const t = window.__app.pages.test; return t.words[t.area.idx]; });
    await page.keyboard.type(mistakes && i % 4 === 1 ? `x${w.slice(1)}` : w);
    await page.keyboard.press("Space");
  }
}

test("keycaps: hover lightens, pressing drops 3px", async ({ page }) => {
  await openApp(page, {}, { seed: false });
  const nav = page.locator('.navkey[data-page="history"]');
  const before = await nav.evaluate((e) => getComputedStyle(e).backgroundColor);
  await nav.hover();
  await page.waitForTimeout(200);
  const hover = await nav.evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(hover).not.toBe(before);
  await page.mouse.down();
  await page.waitForTimeout(150);
  const t = await nav.evaluate((e) => getComputedStyle(e).transform);
  expect(t).toMatch(/matrix\(1, 0, 0, 1, 0, 3\)/);
  await page.mouse.up();
});

test("history rows light on hover and select on click", async ({ page }) => {
  await openApp(page);
  await goto(page, "history");
  const row = page.locator(".hbody .hrow").nth(2);
  const before = await row.evaluate((e) => getComputedStyle(e).backgroundColor);
  await row.hover();
  await page.waitForTimeout(150);
  const hover = await row.evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(hover).not.toBe(before);
  await row.click();
  await expect(row).toHaveClass(/sel/);
  await page.mouse.move(5, 5);
  await page.waitForTimeout(150);
  const sel = await row.evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(sel).not.toBe(before);
  await expect(page.getByRole("button", { name: "Delete selected test" })).toBeEnabled();
  await page.screenshot({ path: `${SHOTS}/web-graphite-history-selected.png` });
});

test("stats charts show tooltips on hover", async ({ page }) => {
  await openApp(page);
  await goto(page, "stats");
  const charts = page.locator('section[data-page="stats"] canvas.chart');
  expect(await charts.count()).toBe(2);
  for (let i = 0; i < 2; i++) {
    // tooltips appear within 9px of a dot: hover one
    const pt = await page.evaluate((i) => {
      const c = document.querySelectorAll('section[data-page="stats"] canvas.chart')[i];
      const o = Object.values(window.__app.pages.stats).find((v) => v?.el === c);
      return o.points[Math.floor(o.points.length / 2)];
    }, i);
    const cb = await charts.nth(i).boundingBox();
    await page.mouse.move(cb.x + pt.x, cb.y + pt.y);
    await expect(page.locator(".charttip:visible")).toContainText(/\d/);
    await page.screenshot({ path: `${SHOTS}/web-graphite-stats-tip${i}.png` });
    await page.mouse.move(5, 5);
  }
  // the day picker lists the days, and picking one changes the chart
  await page.locator(".chartcol .combo").first().click();
  const items = page.locator(".menu .menuitem");
  expect(await items.count()).toBeGreaterThan(5);
  await items.nth(3).click();
  await expect(page.locator(".chartcol .combo").first()).not.toContainText("Today");
});

test("difficulty items explain which keys they drill", async ({ page }) => {
  await openApp(page, {}, { seed: false });
  await page.locator(".optbtn").click();
  await page.locator(".menuitem", { hasText: "Difficulty" }).hover();
  await expect(page.locator('.menuitem[title="Weak keys: home row"]')).toBeVisible();
  await expect(page.locator('.menuitem[title="Weak keys: bottom row"]')).toBeVisible();
});

test("ghost caret races the best run", async ({ page }) => {
  await openApp(page, { ghost: true });
  await page.locator("canvas.typing").click();
  await page.keyboard.type("a");
  await page.waitForTimeout(1500);
  const gp = await page.evaluate(() => window.__app.pages.test.area._ghostPoint());
  expect(gp, "ghost is drawn").not.toBeNull();
  await page.screenshot({ path: `${SHOTS}/web-graphite-ghost.png` });
  await page.keyboard.press("Escape");
});

test("results: speed chart tooltip; new best → confetti and banner", async ({ page }) => {
  await openApp(page);
  await page.locator(".modes .segkey", { hasText: "15s" }).click();
  await typeTest(page, { mistakes: true });
  await expect(page.locator(".result")).toBeVisible({ timeout: 20_000 });
  // the scripted typist is far faster than the seeded best (86 wpm)
  const fx = await page.evaluate(() => {
    const f = window.__app.pages.test.fx;
    return { shown: !f.el.hidden, particles: f.particles.length, banners: [f.banner?.title, ...f.queue.map((b) => b.title)] };
  });
  expect(fx.shown).toBe(true);
  expect(fx.particles).toBeGreaterThan(50);
  expect(fx.banners).toContain("NEW PERSONAL BEST");
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${SHOTS}/web-graphite-celebration.png` });
  await expect.poll(() => page.evaluate(() => window.__app.pages.test.fx.el.hidden), { timeout: 15_000 }).toBe(true);
  expect(await sweepForTip(page, page.locator(".result canvas.speedchart"))).toBe(true);
  await expect(page.locator(".charttip:visible")).toContainText("wpm");
  await page.screenshot({ path: `${SHOTS}/web-graphite-results-tip.png` });
});

test("keyboard: hover tip, key press animation, progress view and trend", async ({ page }) => {
  await openApp(page);
  await goto(page, "keyboard");
  const heat = page.locator("canvas.heat");
  const box = await heat.boundingBox();
  const k = await page.evaluate(() => window.__app.pages.keyboard.heat._layout().find((t) => t.ch === "a"));
  await page.mouse.move(box.x + k.x + k.w / 2, box.y + k.y + k.h / 2);
  await expect(page.locator(".keytip")).toBeVisible();
  await expect(page.locator(".keytip")).toContainText(/Accuracy/i);
  await expect(page.locator(".keytip")).toContainText(/Presses/i);
  await expect.poll(() => page.evaluate(() => window.__app.pages.keyboard.heat.amt.get("a") || 0)).toBeGreaterThan(0.9);
  await page.screenshot({ path: `${SHOTS}/web-graphite-keyboard-tip.png` });
  // click → Progress view for that key
  await page.mouse.down(); await page.mouse.up();
  await expect(page.locator(".trendtitle")).toContainText("Key A");
  await expect(page.locator(".progcard")).toBeVisible();
  expect(await page.evaluate(() => window.__app.pages.keyboard.trend.pts.length)).toBeGreaterThan(1);
  await expect(page.getByText(/Trend over \d+ days/)).toBeVisible();
  expect(await sweepForTip(page, page.locator(".progcard canvas").first())).toBe(true);
  await page.screenshot({ path: `${SHOTS}/web-graphite-keyboard-progress.png`, fullPage: true });
  await page.mouse.move(5, 5);
  await page.getByRole("button", { name: "Show all keys" }).click();
  await expect(page.locator(".trendtitle")).toContainText("All keys");
  // a weak-key chip opens that key's trend
  await page.locator(".segkey", { hasText: "Overview" }).click();
  const chip = page.locator(".rowsbox .chip").first();
  const ch = (await chip.locator(".chipkey").textContent()).trim();
  await chip.click();
  await expect(page.locator(".trendtitle")).toContainText(`Key ${ch}`);
  // leaving the page hides the tip
  await goto(page, "stats");
  await expect(page.locator(".keytip")).toBeHidden();
});

test("settings: colour wheel drag, presets, themes, goal, toggles", async ({ page }) => {
  await openApp(page);
  await goto(page, "settings");
  const accent = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim());
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("typetracker.prefs")).accent);
  const a0 = await accent(), s0 = await saved();
  const wheel = page.locator("canvas.wheel");
  await wheel.scrollIntoViewIfNeeded();
  const b = await wheel.boundingBox();
  // drag inside the saturation/value square: preview changes while dragging, saved on release
  await page.mouse.move(b.x + b.width * 0.45, b.y + b.height * 0.45);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.62, b.y + b.height * 0.40, { steps: 5 });
  // like the desktop: while dragging only the sample key and hex preview; the app changes on release
  const live = (await page.locator(".hexlbl").textContent()).trim().toLowerCase();
  expect(live).not.toBe(a0.toLowerCase());
  expect(await accent()).toBe(a0);
  expect(await saved()).toBe(s0);
  await page.mouse.up();
  await expect.poll(saved).toBe(live);
  expect((await accent()).toLowerCase()).toBe(live);
  // drag the hue ring
  await page.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.04);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.96, b.y + b.height * 0.5, { steps: 6 });
  await page.mouse.up();
  expect(await accent()).not.toBe(live);
  await page.screenshot({ path: `${SHOTS}/web-graphite-settings-wheel.png` });
  // a preset dot
  await page.locator(".colordot").nth(6).click();
  await expect(page.locator(".colordot").nth(6)).toHaveClass(/on/);
  // themes: hovering rings a swatch, clicking applies it
  await page.locator(".swatch").nth(1).click();
  await expect.poll(() => page.evaluate(() => window.__app.prefs.theme)).toBe("Sakura");
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.light)).toBe("1");
  // goal slider with the keyboard
  const goal = page.locator('input[type="range"]').first();
  await goal.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => page.evaluate(() => window.__app.prefs.goal)).toBe(6);
  await expect(page.getByText("6 tests / day")).toBeVisible();
  // toggles
  await page.getByText("Show live WPM while typing").click();
  expect(await page.evaluate(() => window.__app.prefs.live)).toBe(false);
  await page.screenshot({ path: `${SHOTS}/web-sakura-settings-changed.png`, fullPage: true });
  await page.getByRole("button", { name: "Reset look to defaults" }).click();
  await expect.poll(() => page.evaluate(() => window.__app.prefs.theme)).toBe("Graphite");
});

test("Tippo: greets, walks without overlapping, reacts to clicks, hides while typing", async ({ page }) => {
  await openApp(page, { mascot: true });
  const cat = page.locator("canvas.mascot");
  await expect(cat).toBeVisible({ timeout: 5000 });
  await expect(page.locator(".bubble")).toContainText(/(morning|afternoon|evening), Sam\./, { timeout: 5000 });
  await page.screenshot({ path: `${SHOTS}/web-graphite-tippo-greet.png` });
  // walks around for a while; never sits inside a keycap, card text or the paper
  const spots = [];
  for (let i = 0; i < 24; i++) {
    await page.waitForTimeout(250);
    const r = await page.evaluate(() => {
      const m = window.__app.mascot, c = document.querySelector("canvas.mascot").getBoundingClientRect();
      const hits = [...document.querySelectorAll(".navkey, canvas.typing, .segkey, .optbtn")].filter((e) => {
        const b = e.getBoundingClientRect();
        // the sprite's feet area (lower half of its canvas) must not sit inside a solid
        const fx0 = c.left + c.width * 0.3, fx1 = c.right - c.width * 0.3, fy = c.top + c.height * 0.72;
        return fx1 > b.left + 2 && fx0 < b.right - 2 && fy > b.top + 4 && fy < b.bottom - 4;
      }).map((e) => e.className);
      return { x: m.fx, y: m.fy, mode: m.mode, hits };
    });
    spots.push(r);
    expect(r.hits, `overlap at ${JSON.stringify(r)}`).toEqual([]);
  }
  const xs = spots.map((s) => s.x);
  // it moved at some point (it rests now and then)
  expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0);
  // five quick clicks
  const box = await cat.boundingBox();
  for (let i = 0; i < 5; i++) {
    const b2 = await cat.boundingBox();
    await page.mouse.click(b2.x + b2.width / 2, b2.y + b2.height * 0.6);
    await page.waitForTimeout(80);
  }
  await expect(page.locator(".bubble")).toContainText("ok ok, that tickles.");
  expect(box).toBeTruthy();
  // typing: Tippo fades out; after the test it comes back with a reaction
  await page.locator(".modes .segkey", { hasText: "15s" }).click();
  await page.locator("canvas.typing").click();
  await page.keyboard.type("the");
  await expect.poll(() => page.evaluate(() => window.__app.mascot.alpha), { timeout: 3000 }).toBeLessThan(0.05);
  await typeTest(page);
  await expect(page.locator(".result")).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => page.evaluate(() => window.__app.mascot.alpha), { timeout: 5000 }).toBeGreaterThan(0.9);
  await expect(page.locator(".bubble")).toBeVisible({ timeout: 8000 });
  await page.screenshot({ path: `${SHOTS}/web-graphite-tippo-react.png` });
  // the settings toggle turns it off
  await goto(page, "settings");
  await page.getByText("Show Tippo, the cat that wanders around the app").click();
  await expect.poll(() => page.evaluate(() => window.__app.mascot.alpha), { timeout: 3000 }).toBeLessThan(0.05);
});

test("Google sign-in (emulator popup)", async ({ page }) => {
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`, { method: "DELETE" });
  await openApp(page, {}, { seed: false });
  await goto(page, "settings");
  const popupP = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Sign in with Google" }).click();
  const popup = await popupP;
  await popup.waitForLoadState();
  await popup.getByText(/Add new account/i).click();
  await popup.locator("#autogen-button").click().catch(() => {});
  await popup.locator("#email-input").fill("google.user@example.com").catch(() => {});
  await popup.locator("#display-name-input").fill("Google User").catch(() => {});
  await popup.getByText(/Sign in with Google\.com/i).click();
  await expect(page.locator(".account")).toContainText("@example.com", { timeout: 15_000 });
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
});

test("GitHub sign-in (emulator popup)", async ({ page }) => {
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`, { method: "DELETE" });
  await openApp(page, {}, { seed: false });
  await goto(page, "settings");
  const popupP = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Sign in with GitHub" }).click();
  const popup = await popupP;
  await popup.waitForLoadState();
  await popup.getByText(/Add new account/i).click();
  await popup.locator("#autogen-button").click().catch(() => {});
  await popup.locator("#email-input").fill("github.user@example.com").catch(() => {});
  await popup.locator("#display-name-input").fill("GitHub User").catch(() => {});
  await popup.getByText(/Sign in with GitHub\.com/i).click();
  await expect(page.locator(".account")).toContainText("@example.com", { timeout: 15_000 });
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Sign in with GitHub" })).toBeVisible();
});

test("account key in the top bar: sign in, synced light, sign out; fits at 900px", async ({ page }) => {
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`, { method: "DELETE" });
  await openApp(page, {}, { seed: false });
  const acct = page.locator(".acctkey");
  await expect(acct).toHaveText(/Sign in/);
  for (const w of [900, 1400]) {
    await page.setViewportSize({ width: w, height: 860 });
    const fit = await page.evaluate(() => {
      const keys = [...document.querySelectorAll(".topbar .navkey")].map((e) => e.getBoundingClientRect());
      const logo = document.querySelector(".logo").getBoundingClientRect();
      return { overflow: document.documentElement.scrollWidth - innerWidth, oneRow: new Set(keys.map((r) => Math.round(r.top))).size, gap: keys[0].left - logo.right };
    });
    expect(fit.overflow, `no sideways scroll at ${w}`).toBeLessThanOrEqual(0);
    expect(fit.oneRow, `one row at ${w}`).toBe(1);
    expect(fit.gap, `logo clear of the keys at ${w}`).toBeGreaterThan(8);
    await page.screenshot({ path: `${SHOTS}/web-graphite-topbar-signedout-${w}.png`, clip: { x: 0, y: 0, width: w, height: 80 } });
  }
  // the menu: Google, GitHub, email link
  await acct.click();
  await expect(page.locator(".menu .menuitem")).toHaveText(["Sign in with Google", "Sign in with GitHub", "Email me a sign-in link..."]);
  await page.screenshot({ path: `${SHOTS}/web-graphite-account-menu.png`, clip: { x: 500, y: 0, width: 900, height: 220 } });
  // email link → Settings with the email box focused
  await page.locator(".menu .menuitem", { hasText: "Email me" }).click();
  await expect(page.locator('section[data-page="settings"]')).toBeVisible();
  await expect(page.getByLabel("Email address")).toBeFocused();
  // Google from the menu
  await acct.click();
  const popupP = page.waitForEvent("popup");
  await page.locator(".menu .menuitem", { hasText: "Google" }).click();
  const popup = await popupP;
  await popup.waitForLoadState();
  await popup.getByText(/Add new account/i).click();
  await popup.locator("#autogen-button").click().catch(() => {});
  await popup.locator("#email-input").fill("sam.typer@example.com").catch(() => {});
  await popup.locator("#display-name-input").fill("Sam Typer").catch(() => {});
  await popup.getByText(/Sign in with Google\.com/i).click();
  await expect(acct).toHaveText(/Sam/, { timeout: 15_000 });
  await expect(acct.locator(".syncled")).toHaveClass(/ok/, { timeout: 15_000 });
  await page.screenshot({ path: `${SHOTS}/web-graphite-topbar-signedin-1400.png`, clip: { x: 0, y: 0, width: 1400, height: 80 } });
  await acct.click();
  await expect(page.locator(".menu .menuitem").first()).toHaveText("sam.typer@example.com");
  await expect(page.locator(".menu")).toContainText("All synced");
  await page.screenshot({ path: `${SHOTS}/web-graphite-account-menu-signedin.png`, clip: { x: 500, y: 0, width: 900, height: 260 } });
  await page.locator(".menu .menuitem", { hasText: "Sign out" }).click();
  await expect(acct).toHaveText(/Sign in/);
  // Sakura too
  await page.evaluate(() => { const a = window.__app; a.prefs.theme = "Sakura"; a.prefs.accent = "#e8706a"; a.prefs.save(); a.applyTheme(); });
  await page.screenshot({ path: `${SHOTS}/web-sakura-topbar-signedout-1400.png`, clip: { x: 0, y: 0, width: 1400, height: 80 } });
});

test("settings account / import / data cards: LCD read-outs, no stray text", async ({ page }) => {
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`, { method: "DELETE" });
  await openApp(page, { theme: "Aluminium", accent: "#b5853a" });
  await goto(page, "settings");
  const card = page.locator(".account");
  await card.scrollIntoViewIfNeeded();
  await expect(card.locator('.acctlcd .cell[data-key="state"] .val')).toHaveText("LOCAL ONLY");
  await expect(card.locator('.acctlcd .cell[data-key="here"] .val')).toHaveText("32 tests");
  await page.setViewportSize({ width: 1280, height: 1000 });
  await card.screenshot({ path: `${SHOTS}/web-aluminium-account-signedout.png` });
  // import a desktop db: the LCD fills in
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import tests.db..." }).click();
  await (await chooser).setFiles(path.resolve("tests/fixtures/sample-desktop.db"));
  await expect(page.locator('.importlcd .cell[data-key="state"] .val')).toHaveText(/DONE|QUEUED/, { timeout: 30_000 });
  await expect(page.locator('.importlcd .cell[data-key="file"] .val')).toHaveText("32");
  await page.locator(".transfer").screenshot({ path: `${SHOTS}/web-aluminium-import.png` });
  // sign in with Google (emulator): LCD shows who, sync, last sync, tests
  const popupP = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Sign in with Google" }).click();
  const popup = await popupP;
  await popup.waitForLoadState();
  await popup.getByText(/Add new account/i).click();
  await popup.locator("#autogen-button").click().catch(() => {});
  await popup.locator("#email-input").fill("aluminium.user@example.com").catch(() => {});
  await popup.locator("#display-name-input").fill("Alu User").catch(() => {});
  await popup.getByText(/Sign in with Google\.com/i).click();
  await expect(card.locator('.acctlcd .cell[data-key="sync"] .val')).toHaveText("ALL SYNCED", { timeout: 30_000 });
  await expect(card.locator('.acctlcd .cell[data-key="who"] .val')).toHaveText("aluminium.user@example.com");
  const n = await page.evaluate(() => window.__app.store.all().length);
  await expect(card.locator('.acctlcd .cell[data-key="tests"] .val')).toHaveText(String(n));
  expect(await card.innerText()).not.toMatch(/\bnull\b|\bundefined\b/);
  await card.screenshot({ path: `${SHOTS}/web-aluminium-account-signedin.png` });
  await page.evaluate(() => { const a = window.__app; a.prefs.theme = "Graphite"; a.prefs.accent = "#ff8a1f"; a.prefs.save(); a.applyTheme(); });
  await card.screenshot({ path: `${SHOTS}/web-graphite-account-signedin.png` });
  await page.locator(".card", { hasText: "Can't be undone" }).screenshot({ path: `${SHOTS}/web-graphite-data.png` });
  await page.setViewportSize({ width: 900, height: 1000 });
  await page.locator(".transfer").screenshot({ path: `${SHOTS}/web-graphite-import-900.png` });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(card.locator('.acctlcd .cell[data-key="state"] .val')).toHaveText("LOCAL ONLY");
});

test("wrong letters stand out in every theme", async ({ page }) => {
  await openApp(page, {}, { seed: false });
  for (const theme of ["Graphite", "Sakura", "Aluminium", "Navy"]) {
    await page.evaluate((t) => {
      const a = window.__app;
      a.prefs.theme = t;
      a.prefs.accent = { Graphite: "#ff8a1f", Sakura: "#e8706a", Aluminium: "#b5853a", Navy: "#ff8a1f" }[t];
      a.prefs.save(); a.applyTheme();
      a.pages.test.reset();
    }, theme);
    await page.locator("canvas.typing").click();
    const w = await page.evaluate(() => window.__app.pages.test.words.slice(0, 4));
    const wrong = (s) => s.replace(/./g, (c, i) => (i === 1 ? (c === "x" ? "q" : "x") : c));
    await page.keyboard.type(w[0]); await page.keyboard.press("Space");             // right
    await page.keyboard.type(wrong(w[1])); await page.keyboard.press("Space");      // one wrong letter
    await page.keyboard.type(`${w[2]}zz`); await page.keyboard.press("Space");      // extra letters
    await page.keyboard.type(wrong(w[3]).slice(0, 3));                              // wrong letter, still typing
    await page.waitForTimeout(150);
    await page.locator("canvas.typing").screenshot({ path: `${SHOTS}/web-${theme.toLowerCase()}-mistakes.png` });
    await page.keyboard.press("Escape");
  }
});
