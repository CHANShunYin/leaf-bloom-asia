import path from "node:path";
import { fileURLToPath } from "node:url";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const projectDir = path.dirname(fileURLToPath(import.meta.url));
const outputPath = path.join(
  projectDir,
  "outputs",
  "01a186ec-3084-7580-bd5f-2b6f7ee3948d",
  "Asia_Common_Plants_EN_ZH-Hant.xlsx",
);

const input = await FileBlob.load(outputPath);
const workbook = await SpreadsheetFile.importXlsx(input);
const sheets = await workbook.inspect({
  kind: "sheet",
  include: "id,name",
  maxChars: 2000,
});
const summary = await workbook.inspect({
  kind: "table",
  sheetId: "About",
  range: "A3:B10",
  include: "values,formulas",
  tableMaxRows: 8,
  tableMaxCols: 2,
  maxChars: 3000,
});
const table = await workbook.inspect({
  kind: "table",
  sheetId: "Plants",
  range: "A1:P5",
  include: "values",
  tableMaxRows: 5,
  tableMaxCols: 16,
  maxChars: 5000,
});
console.log(sheets.ndjson);
console.log(summary.ndjson);
console.log(table.ndjson);
