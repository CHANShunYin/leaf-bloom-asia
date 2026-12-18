import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
const siteDir = path.resolve("site");
const types = new Map([["html","text/html"],["js","text/javascript"],["css","text/css"],["json","application/json"],["svg","image/svg+xml"],["png","image/png"],["jpg","image/jpeg"],["jpeg","image/jpeg"],["webp","image/webp"]]);

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
});
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.route("**/*", (route) => {
  const url = route.request().url();
  if (!url.startsWith("http://127.0.0.1:8765/")) return route.abort();
  const pathname = decodeURIComponent(new URL(url).pathname).replace(/^\/+/, "") || "index.html";
  const file = path.resolve(siteDir, pathname);
  if (!file.startsWith(siteDir)) return route.abort();
  const ext = path.extname(file).slice(1).toLowerCase();
  return fs.readFile(file).then((body) => route.fulfill({ status: 200, contentType: types.get(ext) || "application/octet-stream", body })).catch(() => route.fulfill({ status: 404, body: "not found" }));
});
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});

for (const file of ["index.html", "review.html", "report.html", "codebook.html", "ai-use.html"]) {
  await page.goto(`http://127.0.0.1:8765/${file}?v=audit-${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 15000 });
  await page.waitForTimeout(800);
  const toggle = page.locator("[data-language-switch]").first();
  if (await toggle.count()) {
    const pressed = await toggle.getAttribute("aria-pressed");
    if (pressed !== "true") await toggle.click();
  }
  await page.waitForTimeout(400);
  const lines = await page.evaluate(() => {
    const result = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const text = node.textContent.replace(/\s+/g, " ").trim();
      if (!text || !/[A-Za-z]{3}/.test(text)) continue;
      if (/^(EN|CSV|AI|iNaturalist|Wikidata|Wikipedia|Leaf & Bloom Asia|source_text|target_text|human_checked|ISBN|URL|PDF|CC|BY|SA)/i.test(text)) continue;
      const parent = node.parentElement;
      if (!parent) continue;
      const style = getComputedStyle(parent);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const rect = parent.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (parent.closest(".plant-grid, #review-list, .dialog-content, .compare-content")) continue;
      result.push(text);
    }
    return [...new Set(result)].slice(0, 220);
  });
  console.log(`\n===== ${file} =====`);
  console.log(lines.join("\n"));
}
console.log("\nERRORS", JSON.stringify(errors, null, 2));
await browser.close();
