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

await page.goto("http://127.0.0.1:8765/", { waitUntil: "networkidle" });
const projectLinks = await page.locator(".project-doc-links a").evaluateAll((links) =>
  links.map((link) => ({ text: link.textContent.trim(), href: link.getAttribute("href") })),
);
if (projectLinks.length !== 5) throw new Error(`Expected 5 project links, found ${projectLinks.length}`);
if (projectLinks[0].text !== "Corpus lab" || projectLinks[0].href !== "corpus.html") {
  throw new Error(`Corpus lab should be the first project link: ${JSON.stringify(projectLinks)}`);
}
if (projectLinks[4].text !== "Credits" || projectLinks[4].href !== "credits.html") {
  throw new Error(`Credits should be the fifth project link: ${JSON.stringify(projectLinks)}`);
}
if (projectLinks.some((link) => /學習報告|分類準則|AI 使用聲明/.test(link.text))) {
  throw new Error("Project links still expose the removed parallel Chinese labels");
}

await page.goto("http://127.0.0.1:8765/report.html", { waitUntil: "networkidle" });
if (await page.locator('[data-lang-block="en"]').isHidden()) {
  throw new Error("English report should be the default");
}
if (!(await page.locator('[data-lang-block="zh"]').isHidden())) {
  throw new Error("Chinese report should be hidden by default");
}
const reportText = (await page.locator('[data-lang-block="en"]').textContent()).replace(/\s+/g, " ");
for (const requiredText of [
  "9 errors out of 51",
  "sampling step itself rejected 0 of the 1,800 candidates",
  "C0040 Coralberry was changed from 大羅傘 to 硃砂根",
  "C0282 common water hyacinth was changed from 布袋蓮 to 鳳眼藍",
  "Both suggested changes are integrated in the processed 500-row corpus CSV",
  "ChatGPT",
  "interactive features and visualisation methods for fun browsing and learning",
  "Codebook version 1.1",
  "Codebook change log",
  "Rewrote the descriptions for categories 01–05",
  "look up the meanings behind common English plant names",
  "some names seem almost unhinged",
  "Bilingual Name-Component Network",
  "Naming-Strategy Treemap",
  "Term-Length Scatterplot",
  "Corpus Data Grid",
]) {
  if (!reportText.includes(requiredText)) {
    throw new Error(`Learning report is missing completed analysis text: ${requiredText}`);
  }
}
if ((await page.locator('[data-lang-block="en"] figure.report-figure').count()) !== 4) {
  throw new Error("Learning report should contain one botanical image and three chart figures");
}
for (const requiredFigure of [
  "images/hero-ginger.jpeg",
  "images/report/name-component-network.png",
  "images/report/naming-strategy-treemap.png",
  "images/report/term-length-scatterplot.png",
]) {
  await fs.access(path.join(projectDir, "site", requiredFigure));
}
await page.locator("[data-language-switch]").click();
if (!(await page.locator('[data-lang-block="en"]').isHidden())) {
  throw new Error("English report did not hide after toggling to Chinese");
}
if (await page.locator('[data-lang-block="zh"]').isHidden()) {
  throw new Error("Chinese report did not become visible");
}
const firstTocHref = await page.locator(".doc-sidebar a").first().getAttribute("href");
if (firstTocHref !== "#origin-zh") throw new Error(`Unexpected Chinese TOC href: ${firstTocHref}`);
await page.screenshot({ path: path.join(reviewDir, "learning-report-zh.png"), fullPage: false });

await page.goto("http://127.0.0.1:8765/codebook.html", { waitUntil: "networkidle" });
if (await page.locator('[data-lang-block="zh"]').isHidden()) {
  throw new Error("Language preference did not persist across pages");
}
const categoryCount = await page.locator('[data-lang-block="zh"] .category-card').count();
if (categoryCount !== 5) throw new Error(`Expected 5 categories, found ${categoryCount}`);
await page.screenshot({ path: path.join(reviewDir, "codebook-zh.png"), fullPage: false });

await page.locator("[data-language-switch]").click();
if (!(await page.locator('[data-lang-block="zh"]').isHidden())) {
  throw new Error("Codebook did not switch back to English");
}
const codebookText = (await page.locator(".doc-main").textContent()).replace(/\s+/g, " ");
if (/draft|草稿|初稿|供你修訂|for revision/i.test(codebookText)) {
  throw new Error("Codebook still contains draft notices");
}
for (const requiredDefinition of [
  "When it's clear both CN and EN names describe the same plant",
  "Both names describe the plant, but the main cues do not match",
  "Think of this as motivated imagery.",
  "The CN name imitates the sound of an EN, Latin or “historically transmitted donor word”",
  "Names that do not have a clean name pair",
]) {
  if (!codebookText.includes(requiredDefinition)) {
    throw new Error(`Codebook is missing the student's revised definition: ${requiredDefinition}`);
  }
}

await page.goto("http://127.0.0.1:8765/ai-use.html", { waitUntil: "networkidle" });
if (await page.locator('[data-lang-block="en"]').isHidden()) {
  throw new Error("AI declaration should open in English");
}
const declarationText = (await page.locator('[data-lang-block="en"]').textContent()).replace(/\s+/g, " ");
for (const requiredText of [
  "ChatGPT",
  "scrape publicly available plant entries",
  "fun browsing and learning",
  "find me around 1500-2000 entries of plants common in asia",
  "make a interactive and floral-y website",
  "I want some super fun visualisation methods, thanks <3",
  "I am not a botanical specialist",
  "category 3 (Figurative or culturally motivated) are correct",
  "C0040 Coralberry",
  "C0282 common water hyacinth",
  "data/processed/corpus_500_en_zh_hant.csv",
]) {
  if (!declarationText.includes(requiredText)) {
    throw new Error(`AI declaration is missing required disclosure: ${requiredText}`);
  }
}

await page.goto("http://127.0.0.1:8765/credits.html", { waitUntil: "networkidle" });
if (await page.locator('[data-lang-block="en"]').isHidden()) {
  throw new Error("Credits page should open in English");
}
const creditsText = (await page.locator('[data-lang-block="en"]').textContent()).replace(/\s+/g, " ");
for (const requiredText of [
  "2,581",
  "all-rights-reserved photo records removed",
  "10,059",
  "photo-credit register (CSV)",
  "iNaturalist and its contributors",
  "Wikidata",
  "Wikipedia and Wikimedia contributors",
  "Natural Earth",
  "OpenCC",
]) {
  if (!creditsText.includes(requiredText)) {
    throw new Error(`Credits page is missing: ${requiredText}`);
  }
}
const creditDownloadHref = await page.locator(".credit-download").first().getAttribute("href");
if (creditDownloadHref !== "data/photo-credits.csv") {
  throw new Error(`Unexpected photo-credit register link: ${creditDownloadHref}`);
}
await fs.access(path.join(projectDir, "site", "data", "photo-credits.csv"));

await page.setViewportSize({ width: 390, height: 844 });
await page.goto("http://127.0.0.1:8765/codebook.html", { waitUntil: "networkidle" });
const mobileOverflow = await page.evaluate(
  () => document.documentElement.scrollWidth - window.innerWidth,
);
if (mobileOverflow > 1) throw new Error(`Mobile overflow: ${mobileOverflow}px`);
await page.screenshot({ path: path.join(reviewDir, "codebook-mobile.png"), fullPage: false });

await browser.close();
console.log(
  JSON.stringify(
    {
      projectLinks,
      firstTocHref,
      categoryCount,
      mobileOverflow,
      errors,
    },
    null,
    2,
  ),
);
