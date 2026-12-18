import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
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

await page.goto("http://127.0.0.1:8765/index.html?v=20261218-8", {
  waitUntil: "networkidle",
});
await page.screenshot({
  path: path.join(reviewDir, "hero-desktop.png"),
  fullPage: false,
});

const initialCards = await page.locator("#plant-grid .plant-card").count();
if (initialCards !== 24) throw new Error(`Expected 24 initial cards, got ${initialCards}`);
const heroPhotos = await page.locator("#hero-photo-collage .hero-slide").count();
if (heroPhotos !== 8) throw new Error(`Expected 8 hero slideshow photos, got ${heroPhotos}`);
await page.locator("#hero-photo-collage [data-hero-dot='0']").click();
const activeHeroStart = await page.locator("#hero-photo-collage .hero-slide.is-active").getAttribute("data-hero-slide");
if (activeHeroStart !== "0") throw new Error(`Unexpected initial hero slide: ${activeHeroStart}`);
await page.locator("#hero-photo-collage [data-hero-step='1']").click();
await page.waitForTimeout(150);
const activeHeroNext = await page.locator("#hero-photo-collage .hero-slide.is-active").getAttribute("data-hero-slide");
if (activeHeroNext !== "1") throw new Error(`Hero next button did not advance: ${activeHeroNext}`);
await page.locator("#hero-photo-collage [data-hero-step='-1']").click();
await page.mouse.move(10, 10);
await page.waitForTimeout(100);
const autoplayButton = page.locator("#hero-photo-collage [data-hero-autoplay]");
if ((await autoplayButton.getAttribute("aria-pressed")) !== "true") {
  await autoplayButton.click();
  await page.mouse.move(10, 10);
}
await page.waitForTimeout(5400);
const activeHeroAuto = await page.locator("#hero-photo-collage .hero-slide.is-active").getAttribute("data-hero-slide");
if (activeHeroAuto !== "1") throw new Error(`Hero slideshow did not advance automatically: ${activeHeroAuto}`);
if (await page.locator(".hero-stats").count()) throw new Error("Legacy corpus-count block still visible");

const desktopOverflow = await page.evaluate(
  () => document.documentElement.scrollWidth - window.innerWidth,
);
if (desktopOverflow > 1) {
  const offenders = await page.evaluate(() =>
    [...document.querySelectorAll("body *")]
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName,
          className: String(element.className || ""),
          id: element.id,
          left: Math.round(rect.left),
          right: Math.round(rect.right),
        };
      })
      .filter((item) => item.right > window.innerWidth + 1 || item.left < -1)
      .slice(0, 20),
  );
  throw new Error(
    `Desktop horizontal overflow: ${desktopOverflow}px\n${JSON.stringify(offenders, null, 2)}`,
  );
}

await page.locator("#explore").scrollIntoViewIfNeeded();
await page.waitForTimeout(600);
await page.locator("#explore-query").fill("Hibiscus");
await page.waitForTimeout(400);
const searchHeading = await page.locator("#results-count").textContent();
if (!searchHeading.includes("Hibiscus")) throw new Error("Search result summary did not update");
const searchCards = await page.locator("#plant-grid .plant-card").count();
if (searchCards < 1) throw new Error("Hibiscus search returned no cards");
await page.screenshot({
  path: path.join(reviewDir, "explorer-search.png"),
  fullPage: false,
});

await page.locator("#clear-search").click();
await page.locator("[data-status='native']").click();
await page.waitForTimeout(250);
const nativeSummary = await page.locator("#results-count").textContent();
if (!nativeSummary.includes("Native")) throw new Error("Native filter did not update");
await page.locator("[data-status='all']").click();

const firstCountry = await page.locator("#country-filter option").nth(1).getAttribute("value");
await page.selectOption("#country-filter", firstCountry);
await page.waitForTimeout(250);
const countrySummary = await page.locator("#results-count").textContent();
if (!countrySummary.includes("field-guide filter")) {
  throw new Error("Country filter did not update the explorer");
}
await page.locator("#clear-advanced").click();

await page.locator("#trails").scrollIntoViewIfNeeded();
await page.waitForTimeout(300);
const trailCards = await page.locator("#trail-grid .trail-card").count();
if (trailCards !== 12) throw new Error(`Expected eight regional and four theme trails, got ${trailCards}`);
const trailTitles = await page.locator("#trail-grid .trail-card h3").allTextContents();
for (const requiredTrail of [
  "South Korea",
  "Russia",
  "Wetland wander",
  "Forest canopy",
  "Scented finds",
  "Fern corner",
]) {
  if (!trailTitles.includes(requiredTrail)) {
    throw new Error(`Expected trail is missing: ${requiredTrail}`);
  }
}
const atlasCountries = await page.locator("#asia-atlas .atlas-country").count();
if (atlasCountries !== 48) throw new Error(`Regional atlas is incomplete: ${atlasCountries} areas`);
const atlasPins = await page.locator("#asia-atlas .atlas-pin").count();
if (atlasPins < 40) throw new Error(`Unified atlas is missing numbered pins: ${atlasPins}`);
const atlasBaseViewBox = await page.locator("#asia-atlas").getAttribute("viewBox");
if (!atlasBaseViewBox.startsWith("0.00 0.00 900.00 560.00")) {
  throw new Error(`Atlas does not fit its base frame: ${atlasBaseViewBox}`);
}
if (!(await page.locator("#atlas-pan-x").isDisabled()) || !(await page.locator("#atlas-pan-y").isDisabled())) {
  throw new Error("Atlas pan bars should start locked at 100% zoom");
}
await page.locator("[data-atlas-zoom='in']").click();
const atlasZoomLabel = (await page.locator("#atlas-zoom-label").textContent()).trim();
if (atlasZoomLabel !== "125%") throw new Error(`Atlas zoom control failed: ${atlasZoomLabel}`);
if ((await page.locator("#atlas-pan-x").isDisabled()) || (await page.locator("#atlas-pan-y").isDisabled())) {
  throw new Error("Atlas pan bars did not unlock after zooming in");
}
await page.locator("#atlas-pan-x").evaluate((element) => {
  element.value = "82";
  element.dispatchEvent(new Event("input", { bubbles: true }));
});
await page.locator("#atlas-pan-y").evaluate((element) => {
  element.value = "24";
  element.dispatchEvent(new Event("input", { bubbles: true }));
});
const atlasPannedViewBox = await page.locator("#asia-atlas").getAttribute("viewBox");
if (atlasPannedViewBox === atlasBaseViewBox) throw new Error("Atlas pan bars did not move the viewBox");
await page.locator("[data-atlas-zoom='reset']").click();
const atlasResetViewBox = await page.locator("#asia-atlas").getAttribute("viewBox");
if (!atlasResetViewBox.startsWith("0.00 0.00 900.00 560.00")) {
  throw new Error(`Atlas reset failed: ${atlasResetViewBox}`);
}
const nameGardenCharacters = await page.locator("#character-garden .character-button").count();
const distributionDots = await page.locator("#observation-field .observation-dot").count();
const rankedPlants = await page.locator("#rank-garden .rank-row").count();
if (nameGardenCharacters < 20) throw new Error("Original Chinese-character garden is missing");
if (distributionDots < 100) throw new Error("Original distribution field is missing");
if (rankedPlants < 10) throw new Error("Original observation ranking is missing");
await page.screenshot({
  path: path.join(reviewDir, "atlas-and-trails.png"),
  fullPage: false,
});
await page.locator("#trail-grid .trail-card").first().click();
await page.waitForTimeout(400);
const trailSummary = await page.locator("#results-count").textContent();
if (!trailSummary.includes("field-guide filter")) {
  throw new Error("Trail did not activate a field-guide filter");
}
await page.screenshot({
  path: path.join(reviewDir, "trail-garden.png"),
  fullPage: false,
});
await page.locator("#clear-advanced").click();

await page.locator('#asia-atlas .atlas-pin[data-atlas-country="Taiwan"]').click();
await page.waitForTimeout(300);
const atlasSummary = await page.locator("#results-count").textContent();
if (!atlasSummary.includes("field-guide filter")) {
  throw new Error("Atlas did not activate a country filter");
}
const atlasSelectionText = await page.locator("#atlas-selection").textContent();
if (!atlasSelectionText.includes("Taiwan") || !atlasSelectionText.includes("586")) {
  throw new Error(`Atlas selection summary is incomplete: ${atlasSelectionText}`);
}
const atlasPlantLinks = await page.locator("#atlas-selection [data-open-plant]").count();
if (atlasPlantLinks < 1) throw new Error("Unified atlas did not reveal representative plants");
if ((await page.locator("#atlas-selection [data-atlas-explore]").count()) !== 1) {
  throw new Error("Unified atlas did not reveal an explorer link");
}
await page.locator("#clear-advanced").click();

await page.locator("#plant-grid .plant-open").first().click();
await page.waitForTimeout(500);
if (!(await page.locator("#plant-dialog").evaluate((element) => element.open))) {
  throw new Error("Plant dialog did not open");
}
const dialogTitle = await page.locator("#dialog-title").textContent();
if (!dialogTitle) throw new Error("Plant dialog lacks a title");
const galleryCount = await page.locator(".gallery-thumb").count();
if (galleryCount < 2) throw new Error("Life-stage gallery is missing additional photos");
await page
  .locator("#seasonality-wrap .seasonal-chart, #seasonality-wrap .seasonal-unavailable")
  .first()
  .waitFor({ timeout: 15000 });
await page.locator(".dialog-body").evaluate((element) => {
  element.scrollTop = 900;
});
await page.waitForTimeout(300);
await page.screenshot({
  path: path.join(reviewDir, "plant-dialog-extras.png"),
  fullPage: false,
});

await page.locator("[data-compare-plant]").click();
await page.waitForTimeout(300);
if (!(await page.locator("#compare-dialog").evaluate((element) => element.open))) {
  throw new Error("Lookalike comparison did not open");
}
await page.screenshot({
  path: path.join(reviewDir, "lookalike-comparison.png"),
  fullPage: false,
});
await page.locator("#compare-close").click();

await page.locator("[data-journal-toggle]").click();
await page.locator("[name='journal-place']").fill("Test Garden, Hong Kong");
await page.locator("[name='journal-note']").fill("White flowers with a yellow centre.");
await page.locator("[data-save-journal]").click();
await page.waitForTimeout(500);
const journalCount = (await page.locator("#journal-count").textContent()).trim();
const storedJournal = await page.evaluate(() =>
  JSON.parse(localStorage.getItem("leaf-bloom-journal-v1") || "[]"),
);
if (journalCount !== "1") {
  console.log(JSON.stringify({ journalCount, storedJournal, errors }, null, 2));
  throw new Error("Field journal did not save the entry");
}
await page.locator("#dialog-close").click();
await page.locator("#journal").scrollIntoViewIfNeeded();
await page.waitForTimeout(400);
await page.screenshot({
  path: path.join(reviewDir, "field-journal.png"),
  fullPage: false,
});

await page.locator("#bloom").scrollIntoViewIfNeeded();
await page.waitForTimeout(500);
if ((await page.locator("#bloom-asia-map").count()) !== 0) {
  throw new Error("Duplicate geographic map should be merged into the top atlas");
}
await page.screenshot({
  path: path.join(reviewDir, "bloom-lab.png"),
  fullPage: false,
});
await page.locator("#clear-advanced").click();
await page.locator("#character-garden .character-button").first().click();
await page.waitForTimeout(300);
const characterSummary = await page.locator("#results-count").textContent();
if (!characterSummary.includes("for")) {
  throw new Error("Chinese character discovery did not update the explorer");
}

await page.locator("#quiz").scrollIntoViewIfNeeded();
await page.waitForTimeout(500);
await page.locator(".quiz-choice").first().click();
if (!(await page.locator("#quiz-feedback").evaluate((element) => element.classList.contains("is-visible")))) {
  throw new Error("Quiz feedback did not appear");
}
const spacedRecordCount = await page.evaluate(() => {
  const records = JSON.parse(localStorage.getItem("leaf-bloom-spaced-v1") || "{}");
  return Object.keys(records).length;
});
if (spacedRecordCount < 1) throw new Error("Spaced-review state did not save");
await page.screenshot({
  path: path.join(reviewDir, "quiz-answered.png"),
  fullPage: false,
});

await page.setViewportSize({ width: 390, height: 844 });
await page.goto("http://127.0.0.1:8765/index.html?v=20261218-8", {
  waitUntil: "networkidle",
});
await page.screenshot({
  path: path.join(reviewDir, "hero-mobile.png"),
  fullPage: false,
});
const mobileOverflow = await page.evaluate(
  () => document.documentElement.scrollWidth - window.innerWidth,
);
if (mobileOverflow > 1) throw new Error(`Mobile horizontal overflow: ${mobileOverflow}px`);
await page.locator("#explore").scrollIntoViewIfNeeded();
await page.waitForTimeout(500);
await page.screenshot({
  path: path.join(reviewDir, "explorer-mobile.png"),
  fullPage: false,
});

await page.setViewportSize({ width: 1440, height: 900 });
await page.goto("http://127.0.0.1:8765/index.html?v=20261218-8", {
  waitUntil: "networkidle",
});
const themeBefore = await page.locator("html").getAttribute("data-theme");
await page.locator("#theme-toggle").click();
const themeAfter = await page.locator("html").getAttribute("data-theme");
if (themeBefore === themeAfter) throw new Error("Theme toggle did not change state");
await page.screenshot({
  path: path.join(reviewDir, "night-garden.png"),
  fullPage: false,
});

const growthOptions = await page.locator("#growth-filter option").count();
await browser.close();
console.log(
  JSON.stringify(
    {
      initialCards,
      heroPhotos,
      searchCards,
      firstCountry,
      trailCards,
      atlasCountries,
      nameGardenCharacters,
      distributionDots,
      rankedPlants,
      atlasSummary,
      growthOptions,
      dialogTitle,
      galleryCount,
      atlasPins,
      atlasZoomLabel,
      atlasPannedViewBox,
      trailTitles,
      characterSummary,
      spacedRecordCount,
      themeBefore,
      themeAfter,
      desktopOverflow,
      mobileOverflow,
      errors,
    },
    null,
    2,
  ),
);
