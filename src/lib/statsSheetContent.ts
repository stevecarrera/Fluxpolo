// Copy and layout of the printable stats sheet page, shared by the page, the build-time prerender
// and the tests. Pure module: no browser APIs and no path aliases.
// The PDF and the Excel workbook in public/downloads are built from the same layout by
// scripts/build-stats-sheet-pdf.py and scripts/build-stats-sheet-xlsx.mjs.
// The sheet is one portrait page in two halves. PLAYER cells are always blank: never put names here.

import type { BreadcrumbItem } from "./seoSchema";

export const STATS_SHEET_PATH = "/printable-water-polo-stats-sheet";
export const STATS_SHEET_H1 = "Printable Water Polo Stats Sheet";
export const STATS_SHEET_TITLE = "Printable Water Polo Stats Sheet (PDF & Excel) | FluxPolo";
export const STATS_SHEET_DESCRIPTION =
  "Download a printable water polo stats sheet as a PDF or Excel file. Use the portrait coach sheet with field stats, goalie stats, exclusions, score by quarter, and a goals log.";
export const STATS_SHEET_KICKER = "Game day tools";
export const STATS_SHEET_INTRO =
  "Print one portrait page and track a full water polo game by hand. Download the PDF for the pool deck, or the Excel workbook if you want to type the numbers in after the game.";

export const STATS_SHEET_PDF_NAME = "printable-water-polo-stats-sheet.pdf";
export const STATS_SHEET_PDF_HREF = `/downloads/${STATS_SHEET_PDF_NAME}`;
export const STATS_SHEET_XLSX_NAME = "printable-water-polo-stats-sheet.xlsx";
export const STATS_SHEET_XLSX_HREF = `/downloads/${STATS_SHEET_XLSX_NAME}`;
export const STATS_SHEET_PDF_LABEL = "Download PDF";
export const STATS_SHEET_XLSX_LABEL = "Download Excel (.xlsx)";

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
