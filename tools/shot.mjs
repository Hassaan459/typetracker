// Quick screenshots while developing:
//   node tools/shot.mjs <outdir> [theme=Graphite] [width=1180] [pages=test,history,...] [--typing]
import { chromium } from "@playwright/test";

const [out = "shots", theme = "Graphite", width = "1180", pagesArg = "test", ...flags] = process.argv.slice(2);
const url = process.env.URL || "http://localhost:5173/";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: +width, height: 860 } });
page.on("console", (m) => { if (m.type() === "error") console.log("console:", m.text()); });
page.on("pageerror", (e) => console.log("pageerror:", e.message));
await page.addInitScript(([th]) => {
  if (!localStorage.getItem("typetracker.prefs")) {
    localStorage.setItem("typetracker.prefs", JSON.stringify({ theme: th, name: "Sam", mascot: false }));
  }
}, [theme]);
await page.goto(url);
await page.waitForFunction(() => document.documentElement.classList.contains("ready"));
const seed = flags.find((f) => f.startsWith("--seed="));
if (seed) {
  const fs = await import("node:fs");
  const data = JSON.parse(fs.readFileSync(seed.slice(7), "utf8"));
  await page.evaluate(async (tests) => {
    await window.__app.store.upsertMany(tests);
    window.__app.pages.test.reset();
  }, data.tests);
}
for (const p of pagesArg.split(",")) {
  await page.evaluate((p) => window.__app.setPage(p), p);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/web-${theme.toLowerCase()}-${p}-${width}.png` });
}
if (flags.includes("--typing")) {
  await page.evaluate(() => window.__app.setPage("test"));
  const words = await page.evaluate(() => window.__app.pages.test.words.slice(0, 7));
  for (let i = 0; i < 6; i++) {
    const w = words[i];
    await page.keyboard.type(i === 1 ? "z" + w.slice(1) : w, { delay: 15 });
    await page.keyboard.press("Space");
  }
  await page.keyboard.type(words[6][0]);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/web-${theme.toLowerCase()}-typing-${width}.png` });
}
await browser.close();
