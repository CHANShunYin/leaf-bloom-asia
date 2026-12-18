import fs from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const siteDir = path.join(projectDir, "site");
const reviewDir = path.join(projectDir, "review");
await fs.mkdir(reviewDir, { recursive: true });

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "");
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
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

const corpusSource = await fs.readFile(path.join(siteDir, "corpus.js"), "utf8");
const corpusContext = { window: {} };
vm.runInNewContext(corpusSource, corpusContext);
const corpus = corpusContext.window.CORPUS;
assert(corpus.entries.length === 500, "Corpus data should contain 500 entries");
assert(corpus.metadata.manual_check.human_checked_total === 51, "Manual check total should be 51");
assert(corpus.metadata.manual_check.errors_found === 9, "errors_found should be 9");
assert(corpus.metadata.manual_check.manual_check_completed === true, "Manual check should be marked complete");
assert(corpus.metadata.annotation.codebook_version === "1.1", "Codebook version should be 1.1");

const contentTypes = new Map([
  ["html", "text/html"],
  ["js", "text/javascript"],
  ["css", "text/css"],
  ["json", "application/json"],
  ["svg", "image/svg+xml"],
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["webp", "image/webp"],
]);

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
});
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));

await page.route("**/*", async (route) => {
  const url = route.request().url();
  if (!url.startsWith("http://127.0.0.1:8765/")) return route.abort();
  const pathname = decodeURIComponent(new URL(url).pathname).replace(/^\/+/, "") || "index.html";
  const file = path.resolve(siteDir, pathname);
  try {
    return route.fulfill({
      status: 200,
      contentType: contentTypes.get(path.extname(file).slice(1).toLowerCase()) || "application/octet-stream",
      body: await fs.readFile(file),
    });
  } catch {
    return route.fulfill({ status: 404, body: "not found" });
  }
});

await page.goto(`http://127.0.0.1:8765/corpus.html?v=${Date.now()}`, {
  waitUntil: "domcontentloaded",
});
await page.waitForSelector(".scatter-point");

// 1. All three chart families, controls, captions and initial table.
assert((await page.locator(".viz-caption").count()) === 3, "Expected exactly three visualisation captions");
assert((await page.locator(".scatter-point").count()) === 500, "Scatterplot should render 500 points");
assert((await page.locator(".treemap-tile").count()) === 5, "Treemap should render all five categories");
assert((await page.locator(".network-node").count()) >= 20, "Network should render bilingual component nodes");
assert((await page.locator(".network-edge").count()) === 29, "Default network should render 29 co-occurrence links");
assert((await page.locator("#corpus-tbody tr").count()) === 50, "Default table page should show 50 rows");
assert((await page.locator("#corpus-results-summary").innerText()).includes("500 of 500"), "Initial result summary is wrong");
assert((await page.locator("#hero-count-checked").innerText()).trim() === "51", "Hero checked count is wrong");
assert((await page.locator("#hero-count-errors").innerText()).trim() === "9", "Hero error count is wrong");

// 2. Keyword search updates every chart, table, and the URL.
await page.locator("#corpus-query").fill("fern");
await page.waitForTimeout(180);
const fernPoints = await page.locator(".scatter-point").count();
assert(fernPoints === 11, `Expected 11 fern entries in scatterplot, got ${fernPoints}`);
assert((await page.locator("#corpus-tbody tr").count()) === 11, "Fern search should show 11 table rows");
assert((await page.locator(".treemap-status").innerText()).includes("11"), "Treemap did not respond to search");
assert((await page.locator(".network-status").innerText()).includes("1"), "Network did not respond to search");
assert(page.url().includes("q=fern"), "Search query should be written to URL");
await page.locator("#corpus-clear-search").click();
await page.waitForTimeout(100);
assert((await page.locator(".scatter-point").count()) === 500, "Clearing search should restore all points");

// 3. Direct URL state restores filters and network controls.
await page.goto("http://127.0.0.1:8765/corpus.html?category=direct_description&checked=yes&topn=8&weight=2", {
  waitUntil: "domcontentloaded",
});
await page.waitForSelector(".scatter-point");
assert((await page.locator("#filter-category").inputValue()) === "direct_description", "URL category did not restore");
assert((await page.locator("#filter-checked").inputValue()) === "yes", "URL checked state did not restore");
assert((await page.locator("#network-topn").inputValue()) === "8", "URL top-N did not restore");
assert((await page.locator("#network-weight").inputValue()) === "2", "URL link weight did not restore");
assert((await page.locator(".scatter-point").count()) === 3, "Direct + human-checked should contain 3 points");
await page.locator("#corpus-reset").click();
await page.waitForTimeout(120);
assert((await page.locator(".scatter-point").count()) === 500, "Reset should restore 500 points");
assert(!page.url().includes("category="), "Reset should clear category from URL");

// 4. Treemap sub-block click filters both category and checking status.
await page
  .locator('.treemap-child[data-treemap-category="reframed_description"][data-treemap-checked="yes"]')
  .click();
await page.waitForTimeout(150);
assert((await page.locator("#filter-category").inputValue()) === "reframed_description", "Treemap category filter failed");
assert((await page.locator("#filter-checked").inputValue()) === "yes", "Treemap checking filter failed");
assert((await page.locator(".scatter-point").count()) === 12, "Reframed + checked should contain 12 entries");
await page.locator("#corpus-reset").click();
await page.waitForTimeout(100);

// 5. Network range controls update graph, summary and URL.
const edgesBeforeReduction = await page.locator(".network-edge").count();
await page.locator("#network-topn").evaluate((element) => {
  element.value = "6";
  element.dispatchEvent(new Event("input", { bubbles: true }));
});
await page.locator("#network-weight").evaluate((element) => {
  element.value = "3";
  element.dispatchEvent(new Event("input", { bubbles: true }));
});
await page.waitForTimeout(150);
const reducedEdges = await page.locator(".network-edge").count();
assert(reducedEdges < edgesBeforeReduction, "Network controls should reduce visible edges");
assert(reducedEdges === 3, `Expected 3 edges at top-6/min-3, got ${reducedEdges}`);
assert(page.url().includes("topn=6") && page.url().includes("weight=3"), "Network settings should be in URL");
await page.locator('[data-clear-filter="topn"]').click();
await page.locator('[data-clear-filter="weight"]').click();
await page.waitForTimeout(100);

// 6. Network node click updates search and table.
const networkCircle = page.locator(".network-node-en circle").first();
const networkTerm = await networkCircle.locator("..").getAttribute("data-term");
await networkCircle.scrollIntoViewIfNeeded();
await networkCircle.click();
await page.waitForTimeout(160);
assert((await page.locator("#corpus-query").inputValue()) === networkTerm, "Network click should set search");
assert((await page.locator("#corpus-tbody tr").count()) > 0, "Network search should return table rows");
assert(page.url().includes(`q=${encodeURIComponent(networkTerm)}`) || page.url().includes(`q=${networkTerm}`), "Network search should be in URL");
await page.locator("#corpus-clear-search").click();
await page.waitForTimeout(100);

// 7. Scatter point click updates search and table.
const point = page.locator(".scatter-point").nth(100);
const pointId = await point.getAttribute("data-id");
await point.scrollIntoViewIfNeeded();
await page.mouse.move(0, 0);
await point.click({ force: true });
await page.waitForTimeout(160);
const pointQuery = await page.locator("#corpus-query").inputValue();
assert(pointQuery.length > 0, "Scatter click should write a search term");
assert((await page.locator("#corpus-tbody tr").count()) >= 1, "Scatter click should expose at least one row");
assert(page.url().includes("q="), "Scatter click should update URL");
await page.locator("#corpus-clear-search").click();
await page.waitForTimeout(100);

// 8. Sorting, pagination, and entry detail dialog.
const firstBefore = await page.locator("#corpus-tbody tr").first().getAttribute("data-row-id");
await page.locator('[data-sort-key="source_text"]').click();
await page.waitForTimeout(120);
const firstAfter = await page.locator("#corpus-tbody tr").first().getAttribute("data-row-id");
assert(firstBefore !== firstAfter && firstAfter === "C0298", `Source-name sort should start at C0298, got ${firstAfter}`);
assert(page.url().includes("sort=source_text"), "Sort should be in URL");
await page.locator("#corpus-next").click();
await page.waitForTimeout(180);
assert((await page.locator("#corpus-page-label").innerText()).includes("Page 2 of 10"), "Next page should show page 2 of 10");
assert(page.url().includes("page=2"), "Page number should be in URL");
await page.locator(".row-id-button").first().click();
assert(await page.locator("#entry-dialog").evaluate((element) => element.open), "Entry detail dialog did not open");
assert((await page.locator("#entry-dialog-content").innerText()).includes("Source record"), "Entry dialog lacks source record");
await page.locator("#entry-dialog-close").click();

// 9. CSV export contains every filtered canonical field and all 500 rows.
await page.locator("#corpus-reset").click();
await page.waitForTimeout(140);
const [download] = await Promise.all([
  page.waitForEvent("download"),
  page.locator("#corpus-export").click(),
]);
const exportedText = await fs.readFile(await download.path(), "utf8");
const exportedRows = parseCsv(exportedText);
assert(exportedRows.length === 501, `Expected CSV header + 500 rows, got ${exportedRows.length}`);
for (const required of ["source_text", "target_text", "source", "category", "human_checked", "ai_category", "reviewer_notes"]) {
  assert(exportedRows[0].includes(required), `Export missing field ${required}`);
}
assert(download.suggestedFilename().startsWith("leaf-bloom-corpus-filtered-"), "Unexpected export filename");

// 10. Interface language switch updates charts, captions, legend, and transaction labels.
await page.locator("[data-language-switch]").click();
await page.waitForTimeout(220);
assert((await page.locator("html").getAttribute("lang")) === "zh-Hant", "Chinese interface language was not applied");
assert((await page.locator("#visualizations-title").innerText()).includes("結構"), "Chart section heading did not switch");
assert((await page.locator(".viz-caption").first().innerText()).includes("英文詞數"), "Scatter caption did not switch");
assert((await page.locator(".legend-button").first().innerText()).includes("全部策略"), "Scatter legend did not switch");
assert((await page.locator("#corpus-thead").innerText()).includes("英文名稱"), "Table header did not switch");
await page.screenshot({ path: path.join(reviewDir, "corpus-lab-zh.png"), fullPage: false });
await page.locator("[data-language-switch]").click();
await page.waitForTimeout(160);
assert((await page.locator("html").getAttribute("lang")) === "en", "English interface language did not restore");

// 11. Mobile page does not overflow; chart containers scroll internally.
await page.setViewportSize({ width: 390, height: 844 });
await page.goto("http://127.0.0.1:8765/corpus.html", { waitUntil: "domcontentloaded" });
await page.waitForSelector(".scatter-point");
const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
assert(mobileOverflow <= 1, `Mobile horizontal overflow: ${mobileOverflow}px`);
await page.screenshot({ path: path.join(reviewDir, "corpus-lab-mobile.png"), fullPage: false });
assert(pageErrors.length === 0, `Page errors: ${pageErrors.join("; ")}`);

await browser.close();
console.log(
  JSON.stringify(
    {
      points: 500,
      treemapTiles: 5,
      networkNodes: 23,
      edgesBeforeReduction,
      reducedNetworkEdges: reducedEdges,
      fernEntries: fernPoints,
      scatterSelectedPair: pointId,
      exportedRows: exportedRows.length - 1,
      exportName: download.suggestedFilename(),
      mobileOverflow,
      pageErrors,
    },
    null,
    2,
  ),
);
