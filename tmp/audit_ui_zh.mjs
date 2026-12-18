import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
const siteDir = path.resolve("site");
const types = new Map([["html","text/html"],["js","text/javascript"],["css","text/css"],["json","application/json"],["svg","image/svg+xml"],["png","image/png"],["jpg","image/jpeg"],["jpeg","image/jpeg"],["webp","image/webp"]]);
const browser = await chromium.launch({ headless: true, executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.route("**/*", async (route) => {
  const url = route.request().url();
  if (!url.startsWith("http://127.0.0.1:8765/")) return route.abort();
  const pathname = decodeURIComponent(new URL(url).pathname).replace(/^\/+/, "") || "index.html";
  const file = path.resolve(siteDir, pathname);
  const ext = path.extname(file).slice(1).toLowerCase();
  try { return route.fulfill({ status: 200, contentType: types.get(ext) || "application/octet-stream", body: await fs.readFile(file) }); }
  catch { return route.fulfill({ status: 404, body: "not found" }); }
});
await page.goto(`http://127.0.0.1:8765/index.html?audit=${Date.now()}`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1200);
const toggle = page.locator("[data-language-switch]").first();
if ((await toggle.getAttribute("aria-pressed")) !== "true") await toggle.click();
await page.waitForTimeout(500);

async function collect(stage) {
  const rows = await page.evaluate(() => {
    const selectors = "h1, h2, h3, legend, summary, .mini-label, .panel-note, .trail-type, .trail-card h3, .trail-card p, .plant-card-meta, .eyebrow, .dialog-section-heading, .dialog-meta, .dialog-links, .dialog-fact, .journal-empty, .atlas-selection, .seasonal-caption, .result-count, #country-filter option, #growth-filter option, #color-filter option, #habitat-filter option, #feature-filter option, .review-progress, .review-intro, .review-toolbar, .queue-heading, .review-entry-topline, .review-callout, .review-alias-grid, .review-facts, .corpus-annotation, .review-controls, .decision-button";
    const out = [];
    for (const el of document.querySelectorAll(selectors)) {
      if (el.closest("[hidden], [data-lang-block='en']")) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const t = el.textContent.replace(/\s+/g, " ").trim();
      if (t && /[A-Za-z]{3}/.test(t) && !/^(iNaturalist|Wikidata|Wikipedia|EN|Traditional Chinese|English|✦|✿|♥|♡|Leaf & Bloom Asia)/.test(t)) out.push(t);
    }
    return [...new Set(out)];
  });
  console.log(`\n===== ${stage} =====\n${rows.slice(0, 150).join("\n")}`);
}
await collect("index zh initial");
await page.locator('[data-open-plant]').first().click();
await page.waitForTimeout(700);
await collect("plant dialog zh");
await page.locator("#dialog-close").click();
await page.selectOption("#country-filter", "Taiwan");
await page.waitForTimeout(300);
await collect("atlas selection zh");
await page.locator("#quiz").scrollIntoViewIfNeeded();
await page.locator(".quiz-choice").first().click();
await page.waitForTimeout(300);
await collect("quiz feedback zh");
await page.goto(`http://127.0.0.1:8765/review.html?audit=${Date.now()}`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(800);
await collect("review zh");
await browser.close();
