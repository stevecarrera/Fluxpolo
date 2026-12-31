// Copy and layout of the printable stats sheet page, shared by the page, the build-time prerender
// and the tests. Pure module: no browser APIs and no path aliases.
// The PDF and the Excel workbook in public/downloads are built from the same layout by
// scripts/build-stats-sheet-pdf.py and scripts/build-stats-sheet-xlsx.mjs.
// The sheet is one portrait page in two halves. PLAYER cells are always blank: never put names here.

import type { BreadcrumbItem } from "./seoSchema";

export const STATS_SHEET_PATH = "/printable-water-polo-stats-sheet";
export const STATS_SHEET_H1 = "Printable Water Polo Stats Sheet";
export const STATS_SHEET_TITLE = "Printable Water Polo Stats Sheet & Scoresheet (PDF & Excel) | FluxPolo";
export const STATS_SHEET_DESCRIPTION =
  "Download a printable water polo stats sheet and an NCAA and high school scoresheet as PDF or Excel files. Blank sheets for coaches and scorekeepers, ready to print.";
export const STATS_SHEET_KICKER = "Game day tools";
export const STATS_SHEET_INTRO =
  "Print a blank sheet and track a full water polo game by hand. Choose the portrait coach stats sheet or the landscape NCAA and high school scoresheet, as a PDF to print or an Excel workbook to fill in on a computer.";

export const STATS_SHEET_PDF_NAME = "printable-water-polo-stats-sheet.pdf";
export const STATS_SHEET_PDF_HREF = `/downloads/${STATS_SHEET_PDF_NAME}`;
export const STATS_SHEET_XLSX_NAME = "printable-water-polo-stats-sheet.xlsx";
export const STATS_SHEET_XLSX_HREF = `/downloads/${STATS_SHEET_XLSX_NAME}`;
export const STATS_SHEET_PDF_LABEL = "Download PDF";
export const STATS_SHEET_XLSX_LABEL = "Download Excel (.xlsx)";

export const COACH_SHEET_TITLE = "Coach Stats Sheet";
export const COACH_SHEET_INTRO =
  "The portrait coach sheet tracks field stats, goalie stats, exclusions, score by quarter, and a goals log.";

export const SHEET_PREVIEW_TITLE = "What is on the sheet";
export const SHEET_PREVIEW_LABEL = "Stats sheet preview";

// Header bar
export const SHEET_VS = "vs";
export const SHEET_META_FIELDS = ["DATE:", "LOCATION:"];

// Left half
export const SHEET_FIELD_LABEL = "FIELD STATS";
export const SHEET_FIELD_COLUMNS = ["NO", "PLAYER", "GS", "GP", "SH", "STL", "TO", "ED", "BLK"];
/** Cap numbers 2 through 20, one row each. */
export const SHEET_FIELD_NUMBERS = Array.from({ length: 19 }, (_, i) => String(i + 2));
export const SHEET_GOALIE_LABEL = "GOALIE STATS";
export const SHEET_GOALIE_COLUMNS = ["NO", "PLAYER", "GS", "QP", "GA", "SV", "SF", "STL", "TO"];
export const SHEET_GOALIE_NUMBERS = ["1", "1A", "1B"];
export const SHEET_EXCLUSION_LABEL = "EXCLUSIONS";
export const SHEET_EXCLUSION_COLUMNS = ["#", "TIME", "Q"];
export const SHEET_EXCLUSION_LOGS = 2;
export const SHEET_EXCLUSION_ROWS = 8;
export const SHEET_SCORE_LABEL = "SCORE BY QUARTER";
export const SHEET_SCORE_COLUMNS = ["TEAM", "1Q", "2Q", "3Q", "4Q", "OT", "TOTAL"];
export const SHEET_SCORE_TEAMS = ["Opponent", "Home"];

// Right half
export const SHEET_GOALS_LABEL = "GOALS";
export const SHEET_GOALS_COLUMNS = ["TIME", "QTR", "#", "TEAM", "TYPE", "AST", "SCORE"];
export const SHEET_GOALS_ROWS = 33;

export const SHEET_FOOTER = "fluxpolo.com";

export interface SheetCode {
  code: string;
  meaning: string;
}

export const SHEET_LEGEND_TITLE = "What the abbreviations mean";
export const SHEET_ABBREVIATIONS: SheetCode[] = [
  { code: "GS", meaning: "Game Started" },
  { code: "GP", meaning: "Game Played" },
  { code: "SH", meaning: "Shots" },
  { code: "STL", meaning: "Steals" },
  { code: "TO", meaning: "Turnovers" },
  { code: "ED", meaning: "Exclusions Drawn" },
  { code: "BLK", meaning: "Field Blocks" },
  { code: "QP", meaning: "Quarters Played" },
  { code: "GA", meaning: "Goals Against" },
  { code: "SV", meaning: "Saves" },
  { code: "SF", meaning: "Shots Faced" },
];
export const SHEET_TYPE_CODES_LABEL = "Goal TYPE codes";
export const SHEET_TYPE_CODES: SheetCode[] = [
  { code: "EV", meaning: "Even" },
  { code: "6x5", meaning: "6 on 5" },
  { code: "5M", meaning: "5m Penalty" },
  { code: "CA", meaning: "Counterattack" },
];

export const NCAA_SHEET_TITLE = "NCAA and High School Scoresheet";
export const NCAA_SHEET_INTRO =
  "This landscape scoresheet follows the classic NCAA official scoresheet layout used in college and high school games. It has a White roster on the left, a Dark roster on the right, the notation keys, a running game log in four columns, results by period, and referee lines.";
export const NCAA_PDF_NAME = "ncaa-water-polo-scoresheet.pdf";
export const NCAA_PDF_HREF = `/downloads/${NCAA_PDF_NAME}`;
export const NCAA_XLSX_NAME = "ncaa-water-polo-scoresheet.xlsx";
export const NCAA_XLSX_HREF = `/downloads/${NCAA_XLSX_NAME}`;
export const NCAA_PDF_LABEL = "Download PDF";
export const NCAA_XLSX_LABEL = "Download Excel (.xlsx)";
export const NCAA_PREVIEW_LABEL = "NCAA scoresheet preview";
export const NCAA_HEADER_TITLE = "NCAA Water Polo Scoresheet";
export const NCAA_HEADER_LEFT_FIELDS = ["DATE", "Start Time:", "Finish Time:"];
export const NCAA_HEADER_RIGHT_FIELDS = ["LOCATION", "GAME #"];
export const NCAA_TEAM_LABEL = "TEAM";
export const NCAA_CAP_COLOR_LABEL = "Cap Color";
export const NCAA_TEAM_COLORS = ["WHITE", "DARK"];
export const NCAA_ROSTER_LABELS = ["White roster", "Dark roster"];
export const NCAA_CAPS = ["1", "1A", ...Array.from({ length: 19 }, (_, i) => String(i + 2))];
export const NCAA_PERIODS = ["1ST", "2ND", "3RD", "4TH", "OT 1", "OT 2", "OT 3"];
export const NCAA_CAP_LETTERS = ["C", "A", "P"];
export const NCAA_NAME_LABEL = "NAME";
export const NCAA_ATT_LABEL = "ATT";
export const NCAA_GOALS_BY_PERIOD_LABEL = "GOALS BY PERIOD";
export const NCAA_PERSONAL_FOULS_LABEL = "PERSONAL FOULS";
export const NCAA_NOTE_LABEL = "NOTE";
export const NCAA_PERSONAL_FOUL_BOXES = 3;
export const NCAA_SPRINT_LABEL = "SPRINT";
export const NCAA_TIMEOUTS_LABEL = "TIMEOUTS";
export const NCAA_THIRTY_LABEL = "30 SEC TO";
export const NCAA_SPRINT_BOXES = 7;
export const NCAA_TIMEOUT_BOXES = 4;
export const NCAA_THIRTY_BOXES = 2;
export const NCAA_GOAL_NOTATION = [
  "Notation for goals:",
  "Above: I (natural goal)",
  "E (extra man goal)",
  "P (penalty goal)",
  "Below in REMARKS: G (natural goal), G-P (penalty goal), G-E (extra man goal)",
];
export const NCAA_FOUL_NOTATION = [
  "Notation for fouls:",
  "Above: E1 (exclusion in 1st period)",
  "P1 (penalty foul in 1st period)",
  "Below in REMARKS: E (exclusion foul), P (penalty foul),",
  "E-game misconduct, E-game brutality, E-MAM",
];
export const NCAA_LOG_COLUMNS = ["TIME", "CAP#", "TEAM", "REMARKS", "W-B"];
export const NCAA_LOG_ROWS = [15, 15, 15, 5];
export const NCAA_RESULTS_COLUMNS = ["RESULTS", "W", "D"];
export const NCAA_RESULTS_ROWS = ["1ST", "2ND", "3RD", "4TH", "OT1", "OT2", "OT3", "Total"];
export const NCAA_REFEREE_LINES = [
  "Referee 1 Name (Print)",
  "Referee 1 Signature",
  "Referee 2 Name (Print)",
  "Referee 2 Signature",
];

export const SHEET_CTA_KICKER = "Track it live";
export const SHEET_CTA_TITLE = "Track your next game with FluxPolo";
export const SHEET_CTA_BODY = "Log stats live from your iPad or phone, then export PDF and CSV automatically.";
export const SHEET_CTA_BUTTON_LABEL = "Open FluxPolo";
export const SHEET_CTA_BUTTON_HREF = "/app";

/** Home > Printable Water Polo Stats Sheet */
export function statsSheetBreadcrumbItems(): BreadcrumbItem[] {
  return [
    { name: "Home", path: "/" },
    { name: STATS_SHEET_H1, path: STATS_SHEET_PATH },
  ];
}
