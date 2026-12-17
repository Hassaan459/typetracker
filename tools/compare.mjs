// Put two screenshots side by side (desktop left, web right) into one PNG.
//   node tools/compare.mjs <left.png> <right.png> <out.png> [labelLeft] [labelRight]
import { chromium } from "@playwright/test";
import fs from "node:fs";
const [a, b, out, la = "Desktop (PySide6)", lb = "Web"] = process.argv.slice(2);
const src = (f) => `data:image/png;base64,${fs.readFileSync(f).toString("base64")}`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 2400, height: 900 } });
await page.setContent(`<body style="margin:0;background:#888;font:600 18px sans-serif;display:flex;gap:16px;padding:12px">
  <figure style="margin:0"><figcaption style="padding:0 0 8px">${la}</figcaption><img src="${src(a)}"></figure>
  <figure style="margin:0"><figcaption style="padding:0 0 8px">${lb}</figcaption><img src="${src(b)}"></figure></body>`);
await page.waitForTimeout(200);
const size = await page.evaluate(() => [document.body.scrollWidth, document.body.scrollHeight]);
await page.setViewportSize({ width: size[0], height: size[1] });
await page.screenshot({ path: out, fullPage: true });
await browser.close();
