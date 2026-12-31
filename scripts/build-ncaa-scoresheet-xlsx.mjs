// Builds public/downloads/ncaa-water-polo-scoresheet.xlsx: one landscape Letter page with the classic NCAA
// official scoresheet layout, also used for high school games. Real black borders, shaded bold headers,
// gridlines off, fit to 1x1 page. Run with `node scripts/build-ncaa-scoresheet-xlsx.mjs` after changing the layout.
// exceljs is a dev dependency used only here and in the tests, never in the app.
// Every name, mark, time and score cell stays blank: never put names or game data on this sheet.
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ExcelJS from "exceljs";

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "../public/downloads/ncaa-water-polo-scoresheet.xlsx");

const CAPS = ["1", "1A", ...Array.from({ length: 19 }, (_, i) => String(i + 2))];
const PERIODS = ["1ST", "2ND", "3RD", "4TH", "OT 1", "OT 2", "OT 3"];
const LOG_HEAD = ["TIME", "CAP#", "TEAM", "REMARKS", "W-B"];
const RESULT_ROWS = ["1ST", "2ND", "3RD", "4TH", "OT1", "OT2", "OT3", "Total"];

const BLACK = "FF000000";
const SHADE = "FFE6E6E6";
const GRAY = "FF666666";
const FONT = "Arial";
const THIN = { style: "thin", color: { argb: BLACK } };
const BOX = { top: THIN, left: THIN, bottom: THIN, right: THIN };

// A fine grid of 80 narrow columns (about 2 characters each) so every block can be merged to the width it needs.
// Rosters: left 1 to 36, gutter 37, right 38 to 73. Running log: four groups, the fourth wider so the
// results box and the referee lines fit side by side under it.
const COLS = 80;
const COL_W = 2.0;
const LEFT = 1;
const RIGHT = 38;
const ROSTER_W = 36;
// Offsets inside a roster: CAP, NAME, ATT, 7 periods, 3 personal foul boxes, NOTE, CAP.
const OFF = { cap1: [0, 1], name: [2, 10], att: [11, 12], p0: 13, pw: 2, f0: 27, fw: 2, note: [33, 34], cap2: [35, 35] };
const GROUPS = [[1, 16], [18, 33], [35, 50], [52, 80]];
// Log columns inside a group as [start offset, end offset].
const LOG_SPANS = [[0, 2], [3, 5], [6, 8], [9, 14], [15, 16]];
const LOG_SPANS_WIDE = [[0, 3], [4, 7], [8, 11], [12, 23], [24, 28]];

const workbook = new ExcelJS.Workbook();
workbook.creator = "FluxPolo";
workbook.title = "NCAA and High School Water Polo Scoresheet";
workbook.created = new Date(Date.UTC(2026, 0, 1));
workbook.modified = new Date(Date.UTC(2026, 0, 1));

const ws = workbook.addWorksheet("NCAA Scoresheet", {
  views: [{ showGridLines: false }],
  pageSetup: {
    paperSize: 1, // Letter
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 1,
    showGridLines: false,
    horizontalCentered: true,
    margins: { left: 0.25, right: 0.25, top: 0.3, bottom: 0.3, header: 0.1, footer: 0.1 },
  },
});
ws.columns = Array.from({ length: COLS }, () => ({ width: COL_W }));
const colLetter = (c) => ws.getColumn(c).letter;

/** Borders and styles every cell of a range, merges it, and sets the value on the first cell. */
function box(row, c1, c2, { value, head = false, align = "center", size, bold, wrap = false, r2 } = {}) {
  const lastRow = r2 ?? row;
  for (let r = row; r <= lastRow; r += 1) {
    for (let c = c1; c <= c2; c += 1) {
      const cell = ws.getCell(r, c);
      cell.border = BOX;
      cell.font = { name: FONT, size: size ?? (head ? 7 : 8), bold: bold ?? head, color: { argb: BLACK } };
      cell.alignment = { horizontal: align, vertical: "middle", wrapText: wrap, indent: align === "left" ? 1 : 0 };
      if (head) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: SHADE } };
    }
  }
  if (c2 > c1 || lastRow > row) ws.mergeCells(row, c1, lastRow, c2);
  if (value !== undefined) ws.getCell(row, c1).value = value;
}

function text(row, c1, c2, value, { size = 8, bold = false, align = "left", color = BLACK } = {}) {
  if (c2 > c1) ws.mergeCells(row, c1, row, c2);
  const cell = ws.getCell(row, c1);
  cell.value = value;
  cell.font = { name: FONT, size, bold, color: { argb: color } };
  cell.alignment = { horizontal: align, vertical: "middle" };
}

function underline(row, c1, c2) {
  for (let c = c1; c <= c2; c += 1) ws.getCell(row, c).border = { ...(ws.getCell(row, c).border ?? {}), bottom: THIN };
}

// ---------------------------------------------------------------- header
ws.getRow(1).height = 20;
text(1, 1, 3, "DATE", { size: 8, bold: true });
underline(1, 4, 9);
text(1, 10, 14, "Start Time:", { size: 8, bold: true, align: "right" });
underline(1, 15, 20);
text(1, 21, 26, "Finish Time:", { size: 8, bold: true, align: "right" });
underline(1, 27, 31);
text(1, 33, 48, "NCAA Water Polo Scoresheet", { size: 12, bold: true, align: "center" });
text(1, 50, 55, "LOCATION", { size: 8, bold: true, align: "right" });
underline(1, 56, 66);
text(1, 68, 72, "GAME #", { size: 8, bold: true, align: "right" });
underline(1, 73, 80);

ws.getRow(2).height = 18;
for (const [x, color] of [[LEFT, "WHITE"], [RIGHT, "DARK"]]) {
  text(2, x, x + 2, "TEAM", { size: 8, bold: true });
  underline(2, x + 3, x + 20);
  text(2, x + 22, x + 28, "Cap Color", { size: 8, bold: true, align: "right" });
  text(2, x + 30, x + 35, color, { size: 9, bold: true, align: "left" });
}

// ---------------------------------------------------------------- rosters
const H1 = 3;
const H2 = 4;
const FIRST = 5;
ws.getRow(H1).height = 12;
ws.getRow(H2).height = 15;

function roster(x) {
  const at = ([a, b]) => [x + a, x + b];
  const [cap1a, cap1b] = at(OFF.cap1);
  const [cap2a, cap2b] = at(OFF.cap2);
  const [na, nb] = at(OFF.name);
  const [aa, ab] = at(OFF.att);
  const [noa, nob] = at(OFF.note);
  const period = (k) => [x + OFF.p0 + k * OFF.pw, x + OFF.p0 + k * OFF.pw + OFF.pw - 1];
  const foul = (k) => [x + OFF.f0 + k * OFF.fw, x + OFF.f0 + k * OFF.fw + OFF.fw - 1];

  box(H1, cap1a, cap1b, { value: "C\nA\nP", head: true, size: 6, wrap: true, r2: H2 });
  box(H1, cap2a, cap2b, { value: "C\nA\nP", head: true, size: 6, wrap: true, r2: H2 });
  box(H1, na, nb, { value: "NAME", head: true, r2: H2 });
  box(H1, aa, ab, { value: "ATT", head: true, size: 6.5, r2: H2 });
  box(H1, period(0)[0], period(6)[1], { value: "GOALS BY PERIOD", head: true, size: 6.5 });
  PERIODS.forEach((p, k) => box(H2, ...period(k), { value: p.replace(" ", "\n"), head: true, size: 6, wrap: true }));
  box(H1, foul(0)[0], foul(2)[1], { value: "PERSONAL\nFOULS", head: true, size: 5.5, wrap: true });
  for (let k = 0; k < 3; k += 1) box(H2, ...foul(k), { head: true });
  box(H1, noa, nob, { value: "NOTE", head: true, size: 4.5, r2: H2 });

  CAPS.forEach((cap, i) => {
    const r = FIRST + i;
    ws.getRow(r).height = 13.5;
    box(r, cap1a, cap1b, { value: cap, bold: true, size: 7.5 });
    box(r, na, nb);
    box(r, aa, ab);
    for (let k = 0; k < 7; k += 1) box(r, ...period(k));
    for (let k = 0; k < 3; k += 1) box(r, ...foul(k));
    box(r, noa, nob);
    box(r, cap2a, cap2b, { value: cap, bold: true, size: 7.5 });
    if (cap === "1A") {
      // Dashed rule under the goalie rows, as on the official sheet.
      for (let c = x; c < x + ROSTER_W; c += 1) {
        const cell = ws.getCell(r, c);
        cell.border = { ...cell.border, bottom: { style: "dashed", color: { argb: BLACK } } };
      }
    }
  });
  return { period, foul };
}
const leftRoster = roster(LEFT);
const rightRoster = roster(RIGHT);

// ---------------------------------------------------------------- sprint, timeouts, 30 sec timeouts
const SPRINT = FIRST + CAPS.length;
const TIMEOUTS = SPRINT + 1;
const THIRTY = SPRINT + 2;
for (const r of [SPRINT, TIMEOUTS, THIRTY]) ws.getRow(r).height = 12;
for (const [x, side] of [[LEFT, leftRoster], [RIGHT, rightRoster]]) {
  const p = side.period;
  text(SPRINT, x + 2, x + 12, "SPRINT", { size: 6.5, bold: true, align: "right" });
  for (let k = 0; k < 7; k += 1) box(SPRINT, ...p(k));
  text(TIMEOUTS, x + 2, x + 12, "TIMEOUTS", { size: 6.5, bold: true, align: "right" });
  box(TIMEOUTS, p(0)[0], p(1)[1]);
  box(TIMEOUTS, p(2)[0], p(3)[1]);
  box(TIMEOUTS, p(4)[0], p(5)[1]);
  box(TIMEOUTS, ...p(6), { head: true });
  text(THIRTY, x + 2, x + 12, "30 SEC TO", { size: 6.5, bold: true, align: "right" });
  box(THIRTY, p(0)[0], p(1)[1]);
  box(THIRTY, p(2)[0], p(3)[1]);
}

// ---------------------------------------------------------------- notation keys
const KEYS = THIRTY + 1;
const KEY_L = [
  ["Notation for goals:", true],
  ["Above: I (natural goal)", false],
  ["E (extra man goal)", false],
  ["P (penalty goal)", false],
  ["Below in REMARKS: G (natural goal), G-P (penalty goal), G-E (extra man goal)", false],
];
const KEY_R = [
  ["Notation for fouls:", true],
  ["Above: E1 (exclusion in 1st period)", false],
  ["P1 (penalty foul in 1st period)", false],
  ["Below in REMARKS: E (exclusion foul), P (penalty foul),", false],
  ["E-game misconduct, E-game brutality, E-MAM", false],
];
KEY_L.forEach(([line, bold], i) => {
  ws.getRow(KEYS + i).height = 10.5;
  text(KEYS + i, LEFT, LEFT + ROSTER_W - 1, line, { size: 7, bold });
  text(KEYS + i, RIGHT, RIGHT + ROSTER_W - 1, KEY_R[i][0], { size: 7, bold: KEY_R[i][1] });
});

// ---------------------------------------------------------------- running log
const LOG_HEAD_ROW = KEYS + KEY_L.length;
const LOG_FIRST = LOG_HEAD_ROW + 1;
const LOG_ROWS = 15;
const SHORT_ROWS = 5;
ws.getRow(LOG_HEAD_ROW).height = 13;

function logGroup(index, rows) {
  const [start, end] = GROUPS[index];
  const spans = (index === 3 ? LOG_SPANS_WIDE : LOG_SPANS).map(([a, b]) => [start + a, start + b]);
  if (index === 3) spans[4][1] = end;
  spans.forEach(([c1, c2], i) => box(LOG_HEAD_ROW, c1, c2, { value: LOG_HEAD[i], head: true, size: 6.5 }));
  for (let i = 0; i < rows; i += 1) spans.forEach(([c1, c2]) => box(LOG_FIRST + i, c1, c2));
}
for (let r = LOG_FIRST; r < LOG_FIRST + LOG_ROWS; r += 1) ws.getRow(r).height = 13.5;
[0, 1, 2].forEach((g) => logGroup(g, LOG_ROWS));
logGroup(3, SHORT_ROWS);

// Results and referees under the short fourth group.
const G4 = GROUPS[3][0];
const RES_HEAD = LOG_FIRST + SHORT_ROWS + 1;
const RES = { label: [G4, G4 + 5], w: [G4 + 6, G4 + 8], d: [G4 + 9, G4 + 11] };
box(RES_HEAD, ...RES.label, { value: "RESULTS", head: true, size: 7 });
box(RES_HEAD, ...RES.w, { value: "W", head: true, size: 7 });
box(RES_HEAD, ...RES.d, { value: "D", head: true, size: 7 });
RESULT_ROWS.forEach((name, i) => {
  const r = RES_HEAD + 1 + i;
  box(r, ...RES.label, { value: name, align: "left", size: 7, bold: name === "Total" });
  for (const [c1, c2] of [RES.w, RES.d]) {
    box(r, c1, c2);
    if (name === "Total") {
      // Blank until a period score is typed in, so a printed sheet has an empty Total box to write in.
      const L = colLetter(c1);
      ws.getCell(r, c1).value = { formula: `IF(COUNT(${L}${RES_HEAD + 1}:${L}${RES_HEAD + 7})=0,"",SUM(${L}${RES_HEAD + 1}:${L}${RES_HEAD + 7}))`, result: "" };
    }
  }
});
const REF_COL = G4 + 13;
["Referee 1 Name (Print)", "Referee 1 Signature", "Referee 2 Name (Print)", "Referee 2 Signature"].forEach((label, i) => {
  const r = RES_HEAD + 1 + i * 2;
  text(r, REF_COL, COLS, label, { size: 7 });
  underline(r, REF_COL, COLS);
});

// ---------------------------------------------------------------- footer
const FOOT = LOG_FIRST + LOG_ROWS;
ws.getRow(FOOT).height = 12;
text(FOOT, 1, COLS, "fluxpolo.com", { size: 7, align: "center", color: GRAY });
ws.pageSetup.printArea = `A1:${colLetter(COLS)}${FOOT}`;

mkdirSync(dirname(OUT), { recursive: true });
await workbook.xlsx.writeFile(OUT);
console.log(`wrote ${OUT} (footer row ${FOOT}, results header row ${RES_HEAD})`);
