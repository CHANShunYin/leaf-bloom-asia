import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const projectDir = path.dirname(fileURLToPath(import.meta.url));
const reviewDir = path.join(projectDir, "review");
await fs.mkdir(reviewDir, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("console", (message) => {
  if (message.type() === "error") errors.push(`console: ${message.text()}`);
});
page.on("pageerror", (error) => errors.push(`page: ${error.message}`));

await page.goto("http://127.0.0.1:8765/review.html", { waitUntil: "networkidle" });
const queueItems = await page.locator("#review-list .review-list-item").count();
if (queueItems !== 1800) throw new Error(`Expected 1,800 queue entries, got ${queueItems}`);
const firstTitle = await page.locator(".review-entry-body h2").textContent();
if (!firstTitle) throw new Error("Review editor did not render an entry");

await page.screenshot({
  path: path.join(reviewDir, "review-desktop.png"),
  fullPage: false,
});

await page.locator('[data-review-rating="4"]').click();
await page.locator("[data-review-notes]").fill("Names and photo checked; verify the Chinese aliases later.");
await page.locator('[data-review-decision="yes"]').click();
await page.waitForTimeout(250);

const progress = await page.locator("#review-progress-label").textContent();
if (!progress.includes("1 of 1,800 reviewed")) {
  throw new Error(`Review progress did not update: ${progress}`);
}

const storedReview = await page.evaluate(() => {
  const data = JSON.parse(localStorage.getItem("leaf-bloom-review-v1") || "{}");
  return Object.values(data)[0];
});
if (storedReview.decision !== "yes" || storedReview.rating !== 4 || !storedReview.notes) {
  throw new Error(`Review did not persist correctly: ${JSON.stringify(storedReview)}`);
}

await page.locator('[data-review-nav="next"]').click();
await page.locator('[data-review-decision="no"]').click();
await page.waitForTimeout(200);

await page.selectOption("#review-filter", "no");
await page.waitForTimeout(200);
const flaggedQueue = await page.locator("#review-list .review-list-item").count();
if (flaggedQueue !== 1) throw new Error(`Expected one flagged entry, got ${flaggedQueue}`);

await page.screenshot({
  path: path.join(reviewDir, "review-filtered.png"),
  fullPage: false,
});

const [download] = await Promise.all([
  page.waitForEvent("download"),
  page.locator("#export-review").click(),
]);
if (!download.suggestedFilename().endsWith(".csv")) {
  throw new Error("Review export did not produce a CSV");
}

await page.setViewportSize({ width: 390, height: 844 });
await page.goto("http://127.0.0.1:8765/review.html", { waitUntil: "networkidle" });
const mobileOverflow = await page.evaluate(
  () => document.documentElement.scrollWidth - window.innerWidth,
);
if (mobileOverflow > 1) throw new Error(`Mobile review overflow: ${mobileOverflow}px`);
await page.screenshot({
  path: path.join(reviewDir, "review-mobile.png"),
  fullPage: false,
});

await browser.close();
console.log(
  JSON.stringify(
    {
      queueItems,
      firstTitle,
      progress,
      persisted: {
        decision: storedReview.decision,
        rating: storedReview.rating,
        hasNotes: Boolean(storedReview.notes),
      },
      flaggedQueue,
      exportName: download.suggestedFilename(),
      mobileOverflow,
      errors,
    },
    null,
    2,
  ),
);
