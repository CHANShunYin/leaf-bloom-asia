import fs from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (cell || row.length) {
    row.push(cell.replace(/\r$/, ""));
    rows.push(row);
  }
  return rows;
}

// 1. Validate the generated corpus objects, CSV shape and required fields.
const corpusSource = await fs.readFile(path.join(projectDir, "site", "corpus.js"), "utf8");
const corpusContext = { window: {} };
vm.runInNewContext(corpusSource, corpusContext);
const corpus = corpusContext.window.CORPUS;
assert(corpus?.entries?.length === 500, `Expected 500 JSON entries, got ${corpus?.entries?.length}`);
assert(corpus.metadata.sampling.seed === 2026, "Sampling seed must be 2026");
assert(corpus.metadata.sampling.frame_size === 1800, "Frame size must be 1800");
assert(corpus.metadata.manual_check.sample_size === 50, "Manual-check subset must be 50");
assert(corpus.metadata.manual_check.human_checked_total === 51, "Completed manual check should contain 51 entries");
assert(corpus.metadata.manual_check.manual_check_completed === true, "Manual check should be marked complete per student report");
assert(corpus.metadata.manual_check.errors_found === 9, "Reported errors_found should be 9");
assert(corpus.metadata.annotation.codebook_version === "1.1", "Codebook version should be 1.1");
assert(corpus.metadata.manual_check.random_browsing_entries_checked === 27, "Random-browsing supplement should contain 27 entries");
assert(new Set(corpus.entries.map((entry) => entry.entry_id)).size === 500, "Entry IDs must be unique");
assert(new Set(corpus.entries.map((entry) => entry.corpus_id)).size === 500, "Corpus IDs must be unique");
assert(corpus.entries.filter((entry) => entry.manual_check_sample === "yes").length === 50, "Expected 50 flagged manual-check rows");
const required = ["source_text", "target_text", "source", "category", "human_checked"];
const categories = Object.keys(corpus.metadata.annotation.category_counts);
assert(categories.length === 5, "Expected five working categories");
assert(
  JSON.stringify(categories) === JSON.stringify([
    "direct_description",
    "reframed_description",
    "figurative_cultural",
    "phonetic_loan",
    "unclear_unresolved",
  ]),
  "Taxonomy order or category IDs changed unexpectedly",
);
assert(corpus.metadata.annotation.category_counts.unclear_unresolved === 307, "Merged category 05 should contain 307 entries after review");
assert(Object.values(corpus.metadata.annotation.category_counts).reduce((a, b) => a + b, 0) === 500, "Category counts should total 500");
for (const entry of corpus.entries) {
  for (const field of required) assert(String(entry[field]).trim(), `${entry.corpus_id} has empty ${field}`);
  assert(categories.includes(entry.category), `${entry.corpus_id} has invalid category`);
  assert(["yes", "no"].includes(entry.human_checked), `${entry.corpus_id} has an invalid human_checked value`);
  if (entry.human_checked === "no") {
    assert(entry.category_status === "ai_provisional_not_human_checked", `${entry.corpus_id} lacks provisional status`);
  }
  assert(entry.source.includes(String(entry.inat_taxon_id)) && entry.source.includes("2026-11-26"), `${entry.corpus_id} lacks provenance`);
}
assert(corpus.entries.filter((entry) => entry.human_checked === "yes").length === 51, "Expected 51 imported human-checked entries");
assert(corpus.entries.filter((entry) => entry.manual_check_sample === "yes" && entry.human_checked === "yes").length === 24, "Expected 24 checked entries in the fixed random 50 subset");
assert(corpus.entries.filter((entry) => entry.manual_check_sample === "no" && entry.human_checked === "yes").length === 27, "Expected 27 additional random-browsing entries");
assert(corpus.entries.filter((entry) => entry.ai_category && entry.ai_category !== entry.category).length === 7, "Expected 7 imported category revisions");
const csvText = (await fs.readFile(path.join(projectDir, "data", "processed", "corpus_500_en_zh_hant.csv"), "utf8")).replace(/^\uFEFF/, "");
const csvLines = parseCsv(csvText);
assert(csvLines.length === 501, `Expected CSV header + 500 rows, got ${csvLines.length} rows`);
const csvHeader = csvLines[0];
for (const field of [...required, "corpus_id", "source_corpus", "source_id", "source_date", "source_url", "manual_check_sample"]) {
  assert(csvHeader.includes(field), `CSV is missing ${field}`);
}

// 2. Validate the main browser plant records now carry the same field names.
const plantsSource = await fs.readFile(path.join(projectDir, "site", "plants.js"), "utf8");
const plantsContext = { window: {} };
vm.runInNewContext(plantsSource, plantsContext, { timeout: 20000 });
const plants = plantsContext.window.PLANTS;
assert(plants.length === 1800, "Expected all 1,800 public plant records");
const sapodilla = plants.find((plant) => plant.id === 1296);
assert(sapodilla?.en === "Sapodilla" && sapodilla?.zh === "人心果", "Sapodilla should be restored to the public collection");
assert(sapodilla.description === "", "Sapodilla description should be cleared while keeping other fields");
assert(sapodilla.clue && !/this plant/i.test(sapodilla.clue), "Sapodilla should retain a clean quiz clue");
const sampledPlants = plants.filter((plant) => plant.in_corpus_sample === "yes");
assert(sampledPlants.length === 500, "Expected 500 plants flagged as sampled");
assert(sampledPlants.every((plant) => plant.source_text && plant.target_text && plant.source && plant.category && ["yes", "no"].includes(plant.human_checked)), "Sampled plant records lack required corpus fields");
assert(sampledPlants.filter((plant) => plant.human_checked === "yes").length === 51, "Expected 51 imported human-checked plant records");
assert(sampledPlants.every((plant) => plant.category_basis && plant.category_confidence), "Sampled plant records lack draft rationale");
assert(sampledPlants.every((plant) => plant.photos.every((photo) => String(photo.license || "").trim())), "All-rights-reserved photos remain in galleries");
assert(plants.every((plant) => !plant.image || String(plant.imageLicense || "").trim()), "All-rights-reserved primary photo remains");
assert(plants.filter((plant) => Boolean(plant.image)).length === 1797, "Expected 1,797 plants with a reusable primary photo");
assert(JSON.stringify(plants.filter((plant) => !plant.image).map((plant) => plant.id)) === JSON.stringify([494, 1024, 1700]), "Unexpected plants without a reusable photo");
const c0040 = sampledPlants.find((plant) => plant.corpus_id === "C0040");
const c0282 = sampledPlants.find((plant) => plant.corpus_id === "C0282");
assert(c0040?.target_text === "硃砂根" && c0040?.zh === "硃砂根", "C0040 name correction was not integrated");
assert(c0040?.zhAliases.includes("大羅傘") && !c0040?.zhAliases.includes("硃砂根"), "C0040 aliases were not updated cleanly");
assert(c0282?.target_text === "鳳眼藍" && c0282?.zh === "鳳眼藍", "C0282 name correction was not integrated");
assert(["布袋蓮", "水浮蓮", "千胞胎", "水葫蘆"].every((name) => c0282?.zhAliases.includes(name)), "C0282 alternative names should be retained");
assert(c0040?.name_correction_status === "integrated" && c0282?.name_correction_status === "integrated", "Integrated correction status missing");

// 3. Exercise the real review interface, persistence, filters and CSV export.
const browser = await chromium.launch({
  headless: true,
  executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));
await page.goto(`http://127.0.0.1:8765/review.html?v=${Date.now()}`, { waitUntil: "domcontentloaded" });
await page.waitForSelector(".review-entry-body h2");
assert((await page.locator("#metric-yes").textContent()).trim() === "2", "Imported approved decisions should be counted");
assert((await page.locator("#metric-no").textContent()).trim() === "2", "Imported flagged decisions should be counted");
await page.selectOption("#review-filter", "corpus-500");
await page.waitForTimeout(120);
assert((await page.locator("#review-list .review-list-item").count()) === 500, "Corpus sample queue should contain 500 rows");
await page.selectOption("#review-filter", "manual-check");
await page.waitForTimeout(120);
assert((await page.locator("#review-list .review-list-item").count()) === 50, "Required manual-check queue should contain 50 rows");
await page.selectOption("#review-filter", "human-checked");
await page.waitForTimeout(120);
assert((await page.locator("#review-list .review-list-item").count()) === 51, "Completed human-checked queue should contain 51 rows");
await page.selectOption("#review-filter", "human-unchecked");
await page.waitForTimeout(120);
assert((await page.locator("#review-list .review-list-item").count()) === 449, "Unchecked queue should contain the remaining 449 rows");
const corpusId = (await page.locator(".corpus-badge").first().textContent()).trim();
const originalCategory = await page.locator("[data-corpus-category]").inputValue();
const changedCategory = originalCategory === "direct_description" ? "reframed_description" : "direct_description";
await page.selectOption("[data-corpus-category]", changedCategory);
await page.locator('[data-human-checked="yes"]').click();
await page.locator("[data-corpus-notes]").fill("Automated test: names and category checked against source links.");
await page.waitForTimeout(160);
const progress = (await page.locator("#corpus-progress").textContent()).trim();
assert(progress.includes("Corpus: 52 / 500 human-checked"), `Corpus progress did not update: ${progress}`);
await page.selectOption("#review-filter", "human-checked");
await page.waitForTimeout(120);
assert((await page.locator("#review-list .review-list-item").count()) === 52, "Human-checked filter should return 52 checked entries");
const [download] = await Promise.all([page.waitForEvent("download"), page.locator("#export-review").click()]);
const exported = await fs.readFile(await download.path(), "utf8");
const editedLine = exported.split(/\r?\n/).find((line) => line.includes(`"${corpusId}"`));
assert(editedLine, `Exported CSV lacks edited ${corpusId}`);
assert(editedLine.includes(`"${changedCategory}"`) && editedLine.includes('"yes"'), "Export did not include the edited category and human_checked value");
assert(editedLine.includes("Automated test: names and category checked"), "Export did not include the corpus check note");

// 4. Validate the bilingual codebook structure and required detail in each card.
await page.goto(`http://127.0.0.1:8765/codebook.html?v=${Date.now()}`, { waitUntil: "domcontentloaded" });
assert((await page.locator('[data-lang-block="en"] .category-card').count()) === 5, "English codebook must have five cards");
assert((await page.locator('[data-lang-block="en"] .category-card .category-detail').count()) === 25, "Each English category needs five detail blocks");
const englishCategoryTitles = await page.locator('[data-lang-block="en"] .category-card h3').allTextContents();
assert(
  JSON.stringify(englishCategoryTitles) === JSON.stringify([
    "Direct & descriptive",
    "Reframed, but still descriptive",
    "Figurative or culturally motivated",
    "Phonetic (sound-based) or hybrid loan",
    "Unclear or unresolved",
  ]),
  `Unexpected English category titles: ${JSON.stringify(englishCategoryTitles)}`,
);
await page.locator("[data-language-switch]").click();
assert((await page.locator('[data-lang-block="zh"] .category-card').count()) === 5, "Chinese codebook must have five cards");
assert((await page.locator('[data-lang-block="zh"] .category-card .category-detail').count()) === 25, "Each Chinese category needs five detail blocks");
assert((await page.locator("#worked-examples tbody tr").count()) === 20, "Expected 20 English worked cases");
assert((await page.locator("#worked-examples-zh tbody tr").count()) === 20, "Expected 20 Chinese worked cases");
assert(pageErrors.length === 0, `Page errors: ${pageErrors.join("; ")}`);
await browser.close();

console.log(JSON.stringify({
  corpusEntries: corpus.entries.length,
  sampleSeed: corpus.metadata.sampling.seed,
  manualCheckRows: 50,
  categoryCounts: corpus.metadata.annotation.category_counts,
  csvRows: csvLines.length - 1,
  browserPlants: plants.length,
  sampledPlants: sampledPlants.length,
  reviewProgress: progress,
  exportName: download.suggestedFilename(),
  codebookCategories: 5,
  workedCasesPerLanguage: 20,
  pageErrors,
}, null, 2));
