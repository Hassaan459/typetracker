// End-to-end tests against the Firebase Emulator Suite (auth 9099, firestore 8080).
// Screenshots of every page go to screenshots/ (Graphite + Sakura, 900 and 1400 px).
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const PROJECT = "demo-typetracker";
const FS = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`;
const SAMPLE_DB = path.resolve("tests/fixtures/sample-desktop.db");
// optional: a COPY of a real desktop database (never the original)
const REAL_DB_COPY = process.env.TT_DB_COPY;
const SHOTS = path.resolve("screenshots");
const PAGES = ["test", "history", "stats", "keyboard", "settings"];
fs.mkdirSync(SHOTS, { recursive: true });

async function clearEmulators() {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: "DELETE" });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`, { method: "DELETE" });
}

/** Open the app with fresh local data and the given settings. */
async function openApp(page, prefs = {}) {
  await page.addInitScript((p) => {
    if (!sessionStorage.getItem("tt-init")) {
      sessionStorage.setItem("tt-init", "1");
      localStorage.setItem("typetracker.prefs", JSON.stringify({ name: "Sam", mascot: false, ...p }));
    }
  }, prefs);
  await page.goto("/");
  await page.waitForFunction(() => document.documentElement.classList.contains("ready"));
}

const errors = [];
test.beforeEach(({ page }) => {
  page.on("pageerror", (e) => errors.push(e.message));
});
test.afterEach(() => {
  expect(errors.splice(0), "no uncaught page errors").toEqual([]);
});

async function goto(page, name) {
  await page.locator(`.navkey[data-page="${name}"]`).click();
  await expect(page.locator(`section[data-page="${name}"]`)).toBeVisible();
}

async function importDb(page, file) {
  await goto(page, "settings");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import tests.db..." }).click();
  await (await chooser).setFiles(file);
  const lcd = page.locator(".importlcd");
  await expect(lcd.locator('.cell[data-key="state"] .val')).toHaveText(/DONE|QUEUED/, { timeout: 30_000 });
  const val = (k) => lcd.locator(`.cell[data-key="${k}"] .val`).textContent();
  return `${await val("file")} in the file: ${await val("new")} new, ${await val("have")} already here`;
}

async function signIn(page, email) {
  await goto(page, "settings");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(page.locator(".account")).toContainText("Check");
  const res = await (await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/oobCodes`)).json();
  const code = res.oobCodes.filter((c) => c.email === email && c.requestType === "EMAIL_SIGNIN").pop();
  const link = new URL(code.oobLink);
  await page.goto(`/?mode=signIn&oobCode=${link.searchParams.get("oobCode")}&apiKey=demo-key&lang=en`);
  await page.waitForFunction(() => document.documentElement.classList.contains("ready"));
  await goto(page, "settings");
  await expect(page.locator(".account")).toContainText(email);
}

async function waitSynced(page) {
  await expect.poll(() => page.evaluate(() => window.__app.cloud.status().pending), {
    timeout: 30_000,
    message: await page.evaluate(() => JSON.stringify({ ...window.__app.cloud.status(), user: undefined })),
  }).toBe(0);
}

async function shootAll(page, tag) {
  for (const theme of ["Graphite", "Sakura"]) {
    await page.evaluate((t) => {
      const a = window.__app;
      a.prefs.theme = t;
      a.prefs.accent = { Graphite: "#ff8a1f", Sakura: "#e8706a" }[t];
      a.prefs.save();
      a.applyTheme();
    }, theme);
    for (const w of [900, 1400]) {
      await page.setViewportSize({ width: w, height: 900 });
      for (const p of PAGES) {
        await goto(page, p);
        await page.waitForTimeout(250);
        await page.screenshot({ path: `${SHOTS}/web-${theme.toLowerCase()}-${p}-${w}${tag}.png`, fullPage: true });
        // nothing may stick out sideways at this width
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${p} at ${w}px fits the window`).toBeLessThanOrEqual(0);
      }
    }
  }
  await page.setViewportSize({ width: 1180, height: 860 });
}

test.beforeAll(clearEmulators);

test("empty account: every page shows its empty state", async ({ page }) => {
  await openApp(page);
  await expect(page.locator(".greet")).toContainText("Sam");
  await goto(page, "history");
  await expect(page.getByText("No tests yet. Every test you finish is listed here.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete selected test" })).toBeDisabled();
  await goto(page, "stats");
  await expect(page.getByText("No tests yet. Your day's tests appear here.")).toBeVisible();
  await expect(page.getByText("No tests yet. Your daily averages appear here.")).toBeVisible();
  await goto(page, "keyboard");
  await expect(page.getByText("Take a few tests and your keyboard fills in as you type.")).toBeVisible();
  await shootAll(page, "-empty");
});

test("a real typing test with mistakes, results and history", async ({ page }) => {
  await openApp(page);
  await page.locator(".modes .segkey", { hasText: "15s" }).click();
  await page.locator("canvas.typing").click();
  const words = await page.evaluate(() => window.__app.pages.test.words.slice(0, 40));
  // type with a few mistakes: a wrong letter left in, one fixed with Backspace, one extra letter
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (i % 5 === 1) await page.keyboard.type(`q${w.slice(1)}`, { delay: 25 });             // wrong first letter
    else if (i % 5 === 3) {
      await page.keyboard.type(`${w}x`, { delay: 25 });
      await page.keyboard.press("Backspace");                                               // fixed
    } else if (i === 7) await page.keyboard.type(`${w}zz`, { delay: 25 });                  // extra letters
    else await page.keyboard.type(w, { delay: 25 });
    await page.keyboard.press("Space");
    if (await page.locator(".result").isVisible()) break;
    if (i === 2) {
      await expect(page.locator(".topbar")).toHaveCSS("visibility", "hidden");             // focus mode
      await page.screenshot({ path: `${SHOTS}/web-graphite-typing-1180.png` });
    }
  }
  await expect(page.locator(".result")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".topbar")).toHaveCSS("visibility", "visible");
  const wpm = await page.locator(".result .cell[data-key=wpm] .val").textContent();
  expect(Number(wpm)).toBeGreaterThan(0);
  await expect(page.getByText("Words you stumbled on")).toBeVisible();
  expect(await page.locator(".result .wordchip").count()).toBeGreaterThan(0);
  await page.screenshot({ path: `${SHOTS}/web-graphite-results-1180.png` });
  // Enter starts the next test; the test was saved to history
  await page.keyboard.press("Enter");
  await expect(page.locator(".result")).toBeHidden();
  await goto(page, "history");
  await expect(page.locator(".hbody .hrow")).toHaveCount(1);
  await expect(page.locator(".hbody .lencap")).toHaveText("15s");
  // practice round from the fumbled words is not saved
  await goto(page, "test");
  const n = await page.evaluate(() => window.__app.store.all().length);
  expect(n).toBe(1);
});

test("Tab and Esc restart, the options menu changes the words", async ({ page }) => {
  await openApp(page);
  await page.locator("canvas.typing").click();
  const first = await page.evaluate(() => window.__app.pages.test.words.join(" "));
  await page.keyboard.type("abc");
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => window.__app.pages.test.started)).toBe(false);
  expect(await page.evaluate(() => window.__app.pages.test.words.join(" "))).not.toBe(first);
  await page.keyboard.type("abc");
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => window.__app.pages.test.started)).toBe(false);
  await page.locator(".optbtn").click();
  await page.locator(".menuitem", { hasText: "Content" }).hover();
  await page.locator(".menuitem", { hasText: /^Numbers$/ }).click();
  const words = await page.evaluate(() => window.__app.pages.test.words.slice(0, 20));
  expect(words.every((w) => /^\d+$/.test(w))).toBe(true);
  await expect(page.locator(".opttxt").first()).toContainText("Numbers");
});

test("desktop import: no duplicates on a second import", async ({ page }) => {
  await openApp(page);
  const first = await importDb(page, SAMPLE_DB);
  const n = await page.evaluate(() => window.__app.store.all().length);
  expect(n).toBeGreaterThan(10);
  expect(first).toContain(`${n} new`);
  const second = await importDb(page, SAMPLE_DB);
  expect(second).toContain("0 new");
  expect(await page.evaluate(() => window.__app.store.all().length)).toBe(n);
  // the desktop's numbers come through unchanged
  await goto(page, "history");
  await expect(page.locator(".lcdstrip .cell[data-key=tests] .val")).toHaveText(String(n));
  await shootAll(page, "");
});

test("JSON export and re-import round-trips", async ({ page }) => {
  await openApp(page);
  await importDb(page, SAMPLE_DB);
  const n = await page.evaluate(() => window.__app.store.tests.size);
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export as JSON" }).click();
  const file = await (await dl).path();
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  expect(data.tests.length).toBe(n);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import JSON..." }).click();
  await (await chooser).setFiles(file);
  await expect(page.locator('.importlcd .cell[data-key="state"] .val')).toHaveText(/DONE|QUEUED/);
  await expect(page.locator('.importlcd .cell[data-key="new"] .val')).toHaveText("0");
});

test("sign in, sync to Firestore, a second browser gets the same data", async ({ page, browser }) => {
  await clearEmulators();
  await openApp(page);
  await importDb(page, SAMPLE_DB);                  // made while signed out...
  const n = await page.evaluate(() => window.__app.store.tests.size);
  await signIn(page, "sam@example.com");            // ...moves into the account
  await waitSynced(page);
  expect(await page.evaluate(() => window.__app.store.tests.size)).toBe(n);
  const uid = await page.evaluate(() => window.__app.cloud.user.uid);
  const docs = await fetch(`${FS}/users/${uid}/tests?pageSize=1000`, { headers: { Authorization: "Bearer owner" } }).then((r) => r.json());
  expect(docs.documents.length).toBe(n);
  const summary = await fetch(`${FS}/users/${uid}/meta/summary`, { headers: { Authorization: "Bearer owner" } }).then((r) => r.json());
  expect(Number(summary.fields.tests.integerValue)).toBe(await page.evaluate(() => window.__app.store.all().length));

  // a second browser signs in to the same account and gets everything
  const ctx2 = await browser.newContext();
  const page2 = await ctx2.newPage();
  await openApp(page2);
  await signIn(page2, "sam@example.com");
  await expect.poll(() => page2.evaluate(() => window.__app.store.tests.size), { timeout: 30_000 }).toBe(n);

  // delete one test on browser 1: browser 2 sees it gone after its next sync
  const victim = await page.evaluate(() => window.__app.store.all()[0].id);
  await page.evaluate((id) => window.__app.store.delete(id), victim);
  await waitSynced(page);
  await page2.evaluate(() => window.__app.cloud.syncNow());
  await expect.poll(() => page2.evaluate((id) => window.__app.store.tests.has(id), victim)).toBe(false);

  // offline: a test is queued, then sent when back online
  await ctx2.setOffline(true);
  await page2.evaluate(() => window.dispatchEvent(new Event("offline")));
  await page2.evaluate(() => window.__app.store.add({ mode: 15, wpm: 42, raw: 44, acc: 95, keys: { a: [5, 0, 900, 4] } }));
  await expect.poll(() => page2.evaluate(() => window.__app.cloud.status().pending)).toBeGreaterThan(0);
  await ctx2.setOffline(false);
  await page2.evaluate(() => window.dispatchEvent(new Event("online")));
  await waitSynced(page2);
  const docs2 = await fetch(`${FS}/users/${uid}/tests?pageSize=1000`, { headers: { Authorization: "Bearer owner" } }).then((r) => r.json());
  expect(docs2.documents.filter((d) => !d.fields.deleted).length).toBe(n);   // -1 deleted +1 new

  // delete all on browser 2 empties browser 1 on its next sync
  await page2.evaluate(() => window.__app.cloud.wipe());
  await waitSynced(page2);
  await page.evaluate(() => window.__app.cloud.syncNow());
  await expect.poll(() => page.evaluate(() => window.__app.store.tests.size)).toBe(0);
  await ctx2.close();
});

test("a normal day costs a few reads", async ({ page }) => {
  await clearEmulators();
  await openApp(page);
  await signIn(page, "reads@example.com");
  await importDb(page, SAMPLE_DB);
  await waitSynced(page);
  // count document reads the SDK makes over a reload + sync with nothing new
  const reads = [];
  page.on("request", (r) => { if (r.url().includes(":8080/") && r.method() !== "OPTIONS") reads.push(r.url()); });
  await page.reload();
  await page.waitForFunction(() => document.documentElement.classList.contains("ready"));
  await page.evaluate(() => window.__app.cloud.syncNow());
  await waitSynced(page);
  const listens = await page.evaluate(() => window.__app.store.tests.size);
  expect(listens).toBeGreaterThan(10);   // everything came from IndexedDB, not the cloud
  expect(reads.length).toBeLessThan(15);
});

test("security rules: nobody reads or writes someone else's data", async () => {
  await clearEmulators();
  const signUp = async (email) => (await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: "secret123", returnSecureToken: true }) })).json();
  const a = await signUp("a@example.com"), b = await signUp("b@example.com");
  const doc = { fields: { ts: { stringValue: "2026-12-17T09:00:00" }, mode: { integerValue: "30" }, wpm: { doubleValue: 50 }, acc: { doubleValue: 95 } } };
  const write = (tok, uid) => fetch(`${FS}/users/${uid}/tests/t1?currentDocument.exists=false`, {
    method: "PATCH", headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" }, body: JSON.stringify(doc) });
  // updatedAt must be the server time, so a plain REST write without it is refused even for the owner
  expect((await write(a.idToken, a.localId)).status).toBe(403);
  expect((await write(b.idToken, a.localId)).status).toBe(403);
  const read = (tok, uid) => fetch(`${FS}/users/${uid}/tests`, { headers: tok ? { Authorization: `Bearer ${tok}` } : {} });
  expect((await read(b.idToken, a.localId)).status).toBe(403);
  expect((await read(null, a.localId)).status).toBe(403);
  expect((await read(a.idToken, a.localId)).status).toBe(200);
});

test("a copy of the real desktop database imports cleanly", async ({ page }) => {
  test.skip(!REAL_DB_COPY, "set TT_DB_COPY to a copy of tests.db");
  await openApp(page);
  const msg = await importDb(page, REAL_DB_COPY);
  expect(msg).toMatch(/\d+ new/);
  expect(await importDb(page, REAL_DB_COPY)).toContain("0 new");
});
