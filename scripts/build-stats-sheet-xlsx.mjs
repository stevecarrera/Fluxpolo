// Builds public/downloads/printable-water-polo-stats-sheet.xlsx: one portrait Letter page in two halves,
// with real borders, shaded headers and print setup. Run with `node scripts/build-stats-sheet-xlsx.mjs`
// after changing the sheet layout. exceljs is a dev dependency used only here and in the tests, never in the app.
// Labels and row counts mirror src/lib/statsSheetContent.ts; src/lib/statsSheet.test.tsx fails when they drift.
// PLAYER cells stay blank: never put names on this sheet.
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ExcelJS from "exceljs";

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "../public/downloads/printable-water-polo-stats-sheet.xlsx");

const FIELD = ["NO", "PLAYER", "GS", "GP", "SH", "STL", "TO", "ED", "BLK"];
const FIELD_NUMBERS = Array.from({ length: 19 }, (_, i) => String(i + 2));
const GOALIE = ["NO", "PLAYER", "GS", "QP", "GA", "SV", "SF", "STL", "TO"];
const GOALIE_NUMBERS = ["1", "1A", "1B"];
const EXCLUSION = ["#", "TIME", "Q"];
const EXCLUSION_ROWS = 8;
const SCORE = ["TEAM", "1Q", "2Q", "3Q", "4Q", "OT", "TOTAL"];
const SCORE_TEAMS = ["Opponent", "Home"];
const GOALS = ["TIME", "QTR", "#", "TEAM", "TYPE", "AST", "SCORE"];

const BLACK = "FF000000";
const RED = "FFE4362B";
const SHADE = "FFE6E6E6";
const GRAY = "FF666666";
const FONT = "Arial";
const THIN = { style: "thin", color: { argb: BLACK } };
const BOX = { top: THIN, left: THIN, bottom: THIN, right: THIN };
const ROW_H = 20;

// Columns A to I hold the left half, J is the gutter, K to Q hold the goals log.
const LEFT_COLS = 9;
const RIGHT = 11;
const LAST = 17;
const WIDTHS = [4.6, 15, 4.9, 4.9, 4.9, 4.9, 4.9, 4.9, 4.9, 1.8, 7.4, 5.4, 4.6, 7.8, 6.2, 5.4, 7.4];

const workbook = new ExcelJS.Workbook();
workbook.creator = "FluxPolo";
workbook.title = "Printable Water Polo Stats Sheet";
// Fixed dates keep a rebuild from changing the file when the layout did not change.
workbook.created = new Date(Date.UTC(2026, 0, 1));
workbook.modified = new Date(Date.UTC(2026, 0, 1));

const ws = workbook.addWorksheet("Stats Sheet", {
  views: [{ showGridLines: false }],
  pageSetup: {
    paperSize: 1, // Letter
    orientation: "portrait",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 1,
    showGridLines: false,
    horizontalCentered: true,
    margins: { left: 0.4, right: 0.4, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
  },
});
ws.columns = WIDTHS.map((width) => ({ width }));

/** One bordered table cell. Merged ranges get the border on every cell so the outline is complete. */
function box(row, c1, c2, { value, head = false, align = "center" } = {}) {
  for (let c = c1; c <= c2; c += 1) {
    const cell = ws.getCell(row, c);
    cell.border = BOX;
    cell.font = { name: FONT, size: head ? 7.5 : 9, bold: head, color: { argb: BLACK } };
    cell.alignment = { horizontal: align, vertical: "middle", indent: align === "left" ? 1 : 0 };
    if (head) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: SHADE } };
  }
  if (c2 > c1) ws.mergeCells(row, c1, row, c2);
  if (value !== undefined) ws.getCell(row, c1).value = value;
}

/** Section title: a Swiss red square, then the title in bold black. */
function label(row, col, lastCol, text) {
  ws.mergeCells(row, col, row, lastCol);
  const cell = ws.getCell(row, col);
  cell.value = {
    richText: [
      { text: "\u25A0 ", font: { name: FONT, size: 9, bold: true, color: { argb: RED } } },
      { text, font: { name: FONT, size: 9, bold: true, color: { argb: BLACK } } },
    ],
  };
  cell.alignment = { horizontal: "left", vertical: "bottom" };
  ws.getRow(row).height = 19;
}

/** A table whose columns are spans [firstCol, lastCol]. firsts holds the first cell of each body row. */
function table(row, spans, head, firsts, firstAlign = "center") {
  spans.forEach(([c1, c2], i) => box(row, c1, c2, { value: head[i], head: true }));
  ws.getRow(row).height = ROW_H;
  firsts.forEach((first, r) => {
    spans.forEach(([c1, c2], i) => box(row + 1 + r, c1, c2, i === 0 && first ? { value: first, align: firstAlign } : {}));
    ws.getRow(row + 1 + r).height = ROW_H;
  });
  return row + 1 + firsts.length;
}

const single = (from, count) => Array.from({ length: count }, (_, i) => [from + i, from + i]);

// Header bar: ______ vs ______ on the left, DATE: and LOCATION: on the right. The lines are typed or written on.
const line = (c1, c2) => {
  ws.mergeCells(1, c1, 1, c2);
  for (let c = c1; c <= c2; c += 1) ws.getCell(1, c).border = { bottom: THIN };
  ws.getCell(1, c1).font = { name: FONT, size: 11, bold: true };
  ws.getCell(1, c1).alignment = { horizontal: "left", vertical: "bottom" };
};
const barText = (c1, c2, text, size, horizontal, indent = 0) => {
  if (c2 > c1) ws.mergeCells(1, c1, 1, c2);
  const cell = ws.getCell(1, c1);
  cell.value = text;
  cell.font = { name: FONT, size, bold: true };
  cell.alignment = { horizontal, vertical: "bottom", indent };
};
ws.getRow(1).height = 24;
line(1, 3);
barText(4, 4, "vs", 11, "center");
line(5, 9);
barText(RIGHT, RIGHT, "DATE:", 8, "left");
line(RIGHT + 1, RIGHT + 2);
barText(RIGHT + 3, RIGHT + 4, "LOCATION:", 8, "left", 1);
line(RIGHT + 5, LAST);
// Heavy rule under the header bar.
ws.getRow(2).height = 6;
for (let c = 1; c <= LAST; c += 1) ws.getCell(2, c).border = { bottom: { style: "medium", color: { argb: BLACK } } };

// Left half
let row = 3;
const players = single(1, LEFT_COLS);
label(row, 1, LEFT_COLS, "FIELD STATS");
row = table(row + 1, players, FIELD, FIELD_NUMBERS);
label(row, 1, LEFT_COLS, "GOALIE STATS");
row = table(row + 1, players, GOALIE, GOALIE_NUMBERS);
label(row, 1, LEFT_COLS, "EXCLUSIONS");
// Two logs of equal width: A to C, then E to I with TIME across F to H. Column D is the gap.
table(row + 1, [[1, 1], [2, 2], [3, 3]], EXCLUSION, Array(EXCLUSION_ROWS).fill(""));
row = table(row + 1, [[5, 5], [6, 8], [9, 9]], EXCLUSION, Array(EXCLUSION_ROWS).fill(""));
label(row, 1, LEFT_COLS, "SCORE BY QUARTER");
// TEAM spans NO and PLAYER, the quarters sit in C to G, and TOTAL spans H and I.
const scoreHead = row + 1;
row = table(scoreHead, [[1, 2], ...single(3, 5), [8, 9]], SCORE, SCORE_TEAMS, "left");
SCORE_TEAMS.forEach((_, i) => {
  const r = scoreHead + 1 + i;
  // Blank until a quarter is typed in, so a printed sheet has an empty TOTAL box to write in.
  ws.getCell(r, 8).value = { formula: `IF(COUNT(C${r}:G${r})=0,"",SUM(C${r}:G${r}))`, result: "" };
});
const lastTableRow = row - 1;

// Right half: the goals log runs the full height of the left half.
label(3, RIGHT, LAST, "GOALS");
table(4, single(RIGHT, GOALS.length), GOALS, Array(lastTableRow - 4).fill(""));

// Footer
const footRow = lastTableRow + 1;
ws.mergeCells(footRow, 1, footRow, LAST);
const foot = ws.getCell(footRow, 1);
foot.value = "fluxpolo.com";
foot.font = { name: FONT, size: 7, color: { argb: GRAY } };
foot.alignment = { horizontal: "center", vertical: "bottom" };
ws.getRow(footRow).height = 16;
ws.pageSetup.printArea = `A1:Q${footRow}`;

mkdirSync(dirname(OUT), { recursive: true });
await workbook.xlsx.writeFile(OUT);
console.log(`wrote ${OUT} (${footRow} rows, ${lastTableRow - 4} goal rows)`);
