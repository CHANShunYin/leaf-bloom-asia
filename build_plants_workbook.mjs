import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const projectDir = path.dirname(fileURLToPath(import.meta.url));
const csvPath = path.join(
  projectDir,
  "data",
  "processed",
  "asian_plants_en_zh_hant.csv",
);
const outputDir = path.join(
  projectDir,
  "outputs",
  "01a186ec-3084-7580-bd5f-2b6f7ee3948d",
);
const outputPath = path.join(
  outputDir,
  "Asia_Common_Plants_EN_ZH-Hant.xlsx",
);
const fontFamily = "Microsoft JhengHei";

const csvText = (await fs.readFile(csvPath, "utf8")).replace(/^\uFEFF/, "");
const workbook = await Workbook.fromCSV(csvText, { sheetName: "Plants" });
const plants = workbook.worksheets.getItem("Plants");
const about = workbook.worksheets.add("About");
const lastRow = 1801;

function asNumbers(range) {
  range.values = range.values.map(([value]) => {
    if (value === null || value === undefined || value === "") return [null];
    return [Number(String(value).replaceAll(",", ""))];
  });
}

for (const column of ["A", "B", "H", "I", "L"]) {
  asNumbers(plants.getRange(`${column}2:${column}${lastRow}`));
}

plants.getRange("A1:P1").values = [[
  "Entry",
  "Asia rank",
  "English name",
  "Traditional Chinese name",
  "Scientific name",
  "Other English names",
  "Other Chinese names",
  "Asia observations",
  "Global observations",
  "Status in Asia",
  "Name sources",
  "iNaturalist ID",
  "Wikidata ID",
  "iNaturalist URL",
  "Wikidata URL",
  "Wikipedia URL",
]];

plants.showGridLines = false;
plants.tabColor = "#1F4E78";
const table = plants.tables.add(`A1:P${lastRow}`, true, "AsianPlantsTable");
table.style = "TableStyleMedium2";
table.showFilterButton = true;
table.showBandedColumns = false;

plants.getRange(`A1:P${lastRow}`).format.font = {
  name: fontFamily,
  size: 10,
  color: "#1F2937",
};
plants.getRange("A1:P1").format = {
  fill: "#1F4E78",
  font: { name: fontFamily, size: 10, bold: true, color: "#FFFFFF" },
  verticalAlignment: "center",
  horizontalAlignment: "center",
  wrapText: true,
};
plants.getRange("A1:P1").format.rowHeight = 32;
plants.getRange(`A2:P${lastRow}`).format.verticalAlignment = "center";
plants.getRange(`A2:B${lastRow}`).format.numberFormat = "#,##0";
plants.getRange(`A2:B${lastRow}`).format.horizontalAlignment = "right";
plants.getRange(`H2:I${lastRow}`).format.numberFormat = "#,##0";
plants.getRange(`H2:I${lastRow}`).format.horizontalAlignment = "right";
plants.getRange(`L2:L${lastRow}`).format.numberFormat = "0";
plants.getRange(`L2:L${lastRow}`).format.horizontalAlignment = "right";

const widths = {
  A: 9,
  B: 13,
  C: 28,
  D: 28,
  E: 30,
  F: 40,
  G: 52,
  H: 18,
  I: 18,
  J: 20,
  K: 42,
  L: 16,
  M: 14,
  N: 45,
  O: 45,
  P: 55,
};
for (const [column, width] of Object.entries(widths)) {
  plants.getRange(`${column}1:${column}${lastRow}`).format.columnWidth = width;
}

plants.freezePanes.freezeRows(1);
plants.freezePanes.freezeColumns(3);

about.showGridLines = false;
about.tabColor = "#3B6D8F";
about.getRange("A1:B1").values = [["Asia common plants", "English–Traditional Chinese dataset"]];
about.getRange("A1:B1").format = {
  fill: "#1F4E78",
  font: { name: fontFamily, size: 16, bold: true, color: "#FFFFFF" },
  verticalAlignment: "center",
};
about.getRange("A1:B1").format.rowHeight = 34;
about.getRange("A3:B10").values = [
  ["Metric", "Value"],
  ["Plant species", `=COUNTA(Plants!A2:A${lastRow})`],
  ["Rows with other English names", `=ROWS(Plants!F2:F${lastRow})-COUNTBLANK(Plants!F2:F${lastRow})`],
  ["Rows with other Chinese names", `=ROWS(Plants!G2:G${lastRow})-COUNTBLANK(Plants!G2:G${lastRow})`],
  ["Rows with a native status", `=COUNTIF(Plants!J2:J${lastRow},"native")`],
  ["Rows with an introduced status", `=COUNTIF(Plants!J2:J${lastRow},"introduced")`],
  ["Rows with Wikidata IDs", `=ROWS(Plants!M2:M${lastRow})-COUNTBLANK(Plants!M2:M${lastRow})`],
  ["Maximum Asia observations", `=MAX(Plants!H2:H${lastRow})`],
];
about.getRange("A3:B3").format = {
  fill: "#D9EAF3",
  font: { name: fontFamily, size: 10, bold: true, color: "#17324D" },
};
about.getRange("B4:B10").format.numberFormat = "#,##0";
about.getRange("B4:B10").format.horizontalAlignment = "right";

about.getRange("A12:B12").values = [["Method", "Definition"]];
about.getRange("A12:B12").format = {
  fill: "#D9EAF3",
  font: { name: fontFamily, size: 10, bold: true, color: "#17324D" },
};
about.getRange("A13:B18").values = [
  [
    "Asia ranking",
    "Top unique plant species by research-grade iNaturalist observation count within the Asia place. Ranks can have gaps because species without complete English and Traditional Chinese names were excluded.",
  ],
  [
    "“Common” definition",
    "This is observation frequency in a citizen-science platform, not a formal ecological abundance, biomass, or distribution census. Observer activity and identification coverage affect the ranking.",
  ],
  [
    "English names",
    "iNaturalist English common names, supplemented by English labels and aliases from Wikidata where available.",
  ],
  [
    "Traditional Chinese names",
    "iNaturalist zh-TW primary names are preserved exactly as provided. Supplementary Chinese aliases from Wikidata are converted from Simplified Chinese to Traditional Chinese with OpenCC (s2t) when needed.",
  ],
  [
    "Scientific names",
    "iNaturalist currently accepted taxon name for each taxon ID. Taxonomic status and common names can change after the collection date.",
  ],
  [
    "Collection date",
    "2026-11-26 (Asia/Hong_Kong).",
  ],
];
about.getRange("A13:B18").format.verticalAlignment = "top";
about.getRange("B13:B18").format.wrapText = true;
for (let row = 13; row <= 18; row += 1) {
  about.getRange(`A${row}:B${row}`).format.rowHeight = 52;
}

about.getRange("A20:B24").values = [
  ["Source", "URL"],
  ["iNaturalist Asia plant ranking", "https://api.inaturalist.org/v1/observations/species_counts?place_id=97395&taxon_id=47126&quality_grade=research&locale=en"],
  ["iNaturalist Asia place", "https://www.inaturalist.org/places/asia"],
  ["iNaturalist taxon pages", "https://www.inaturalist.org/taxa"],
  ["Wikidata", "https://www.wikidata.org/"],
];
about.getRange("A20:B20").format = {
  fill: "#D9EAF3",
  font: { name: fontFamily, size: 10, bold: true, color: "#17324D" },
};
about.getRange("A1:B24").format.font = {
  name: fontFamily,
  size: 10,
  color: "#1F2937",
};
about.getRange("A1:B1").format.font = {
  name: fontFamily,
  size: 16,
  bold: true,
  color: "#FFFFFF",
};
about.getRange("A3:A10").format.font = {
  name: fontFamily,
  size: 10,
  bold: true,
  color: "#17324D",
};
about.getRange("A12:A24").format.font = {
  name: fontFamily,
  size: 10,
  bold: true,
  color: "#17324D",
};
about.getRange("A:A").format.columnWidth = 32;
about.getRange("B:B").format.columnWidth = 110;
about.getRange("B5:B24").format.wrapText = true;
about.freezePanes.freezeRows(1);

workbook.recalculate();
await fs.mkdir(outputDir, { recursive: true });

const tableCheck = await workbook.inspect({
  kind: "table",
  sheetId: "Plants",
  range: "A1:P12",
  include: "values,formulas",
  tableMaxRows: 12,
  tableMaxCols: 16,
  maxChars: 7000,
});
const metricsCheck = await workbook.inspect({
  kind: "table",
  sheetId: "About",
  range: "A1:B10",
  include: "values,formulas",
  tableMaxRows: 10,
  tableMaxCols: 2,
  maxChars: 3000,
});
console.log(tableCheck.ndjson);
console.log(metricsCheck.ndjson);

const preview = await workbook.render({
  sheetName: "Plants",
  range: "A1:G12",
  autoCrop: "all",
  scale: 1,
  format: "png",
});
await fs.writeFile(
  path.join(outputDir, "plants_preview.png"),
  new Uint8Array(await preview.arrayBuffer()),
);
const aboutPreview = await workbook.render({
  sheetName: "About",
  range: "A1:B24",
  autoCrop: "all",
  scale: 1,
  format: "png",
});
await fs.writeFile(
  path.join(outputDir, "about_preview.png"),
  new Uint8Array(await aboutPreview.arrayBuffer()),
);

const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(outputPath);
console.log(JSON.stringify({ outputPath, rows: lastRow - 1 }));
