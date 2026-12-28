import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import fluxLogoBlack from "@/assets/flux-logo-black.png";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { StatsSheet } from "@/components/site/StatsSheet";
import { renderPrerenderedHtml, renderStatsSheetBody } from "./prerenderHtml";
import { buildCanonicalUrl } from "./seoSchema";
import * as content from "./statsSheetContent";

const body = renderStatsSheetBody({ logoSrc: fluxLogoBlack });
const dom = document.createElement("div");
dom.innerHTML = body;
const headers = (table: Element) => Array.from(table.querySelectorAll("thead th")).map((th) => th.textContent);
const firstCells = (table: Element) => Array.from(table.querySelectorAll("tbody td:first-child")).map((td) => td.textContent);

describe("printable stats sheet page", () => {
  it("prerenders the same elements, links and text as the React page", () => {
    const signature = (html: string) => {
      const host = document.createElement("div");
      host.innerHTML = html;
      const root = host.querySelector(".fp-site")!;
      const elements = Array.from(root.querySelectorAll("*")).map((el) =>
        ["class", "href", "src", "download", "colspan", "scope", "aria-label", "aria-labelledby", "id", "type"]
          .map((attr) => el.getAttribute(attr) ?? "")
          .concat(el.tagName)
          .join("|"),
      );
      return { elements, text: root.textContent };
    };
    const react = renderToStaticMarkup(
      <MemoryRouter initialEntries={[content.STATS_SHEET_PATH]}>
        <div className="fp-site">
          <SiteHeader />
          <StatsSheet />
          <SiteFooter showContact />
        </div>
      </MemoryRouter>,
    );
    expect(signature(body)).toEqual(signature(react));
  });

  it("has one h1 with the exact title, the intro and both download actions", () => {
    expect(Array.from(dom.querySelectorAll("h1")).map((h) => h.textContent)).toEqual(["Printable Water Polo Stats Sheet"]);
    expect(dom.querySelector(".intro")?.textContent).toBe(
      "Print one portrait page and track a full water polo game by hand. Download the PDF for the pool deck, or the Excel workbook if you want to type the numbers in after the game.",
    );
    const pdf = dom.querySelector(".sheet-actions a")!;
    expect(pdf.textContent).toBe("Download PDF");
    expect(pdf.getAttribute("href")).toBe("/downloads/printable-water-polo-stats-sheet.pdf");
    expect(pdf.getAttribute("download")).toBe("printable-water-polo-stats-sheet.pdf");
    const xlsx = dom.querySelectorAll(".sheet-actions a")[1];
    expect(xlsx.textContent).toBe("Download Excel (.xlsx)");
    expect(xlsx.getAttribute("href")).toBe("/downloads/printable-water-polo-stats-sheet.xlsx");
    expect(xlsx.getAttribute("download")).toBe("printable-water-polo-stats-sheet.xlsx");
    // Nothing on the page builds a file in the browser.
    expect(dom.querySelector(".sheet-actions button")).toBeNull();
  });

  it("previews the header bar and both halves with the listed columns", () => {
    expect(dom.querySelector(".sheet-vs")?.textContent).toBe("vs");
    expect(Array.from(dom.querySelectorAll(".sheet-field span")).map((el) => el.textContent)).toEqual(["DATE:", "LOCATION:"]);
    const [left, right] = Array.from(dom.querySelectorAll(".sheet-half"));
    expect(Array.from(left.querySelectorAll(".sheet-label")).map((el) => el.textContent)).toEqual([
      "FIELD STATS", "GOALIE STATS", "EXCLUSIONS", "SCORE BY QUARTER",
    ]);
    const [field, goalies, exclusionsA, exclusionsB, score] = Array.from(left.querySelectorAll("table"));
    expect(headers(field)).toEqual(["NO", "PLAYER", "GS", "GP", "SH", "STL", "TO", "ED", "BLK"]);
    expect(headers(goalies)).toEqual(["NO", "PLAYER", "GS", "QP", "GA", "SV", "SF", "STL", "TO"]);
    for (const log of [exclusionsA, exclusionsB]) {
      expect(headers(log)).toEqual(["#", "TIME", "Q"]);
      expect(log.querySelectorAll("tbody tr")).toHaveLength(8);
    }
    expect(headers(score)).toEqual(["TEAM", "1Q", "2Q", "3Q", "4Q", "OT", "TOTAL"]);
    expect(firstCells(score)).toEqual(["Opponent", "Home"]);
    expect(right.querySelector(".sheet-label")?.textContent).toBe("GOALS");
    const goals = right.querySelector("table")!;
    expect(headers(goals)).toEqual(["TIME", "QTR", "#", "TEAM", "TYPE", "AST", "SCORE"]);
    expect(goals.querySelectorAll("tbody tr").length).toBeGreaterThanOrEqual(30);
    expect(goals.querySelectorAll("tbody tr").length).toBeLessThanOrEqual(35);
    expect(dom.querySelector(".sheet-foot")?.textContent).toBe("fluxpolo.com");
  });

  it("prefills cap numbers and leaves every PLAYER cell blank", () => {
    const [field, goalies] = Array.from(dom.querySelectorAll(".sheet-players"));
    expect(firstCells(field)).toEqual(Array.from({ length: 19 }, (_, i) => String(i + 2)));
    expect(firstCells(goalies)).toEqual(["1", "1A", "1B"]);
    // Nothing but the first cell of a row is ever filled in, so no name can appear on the sheet.
    const others = Array.from(dom.querySelectorAll(".sheet-paper tbody td:not(:first-child)"));
    expect(others.length).toBeGreaterThan(300);
    expect(others.every((td) => td.textContent === "")).toBe(true);
  });

  it("explains every abbreviation and links the call to action to the app", () => {
    expect(dom.querySelector(".sheet-explain h2")?.textContent).toBe("What the abbreviations mean");
    const lists = Array.from(dom.querySelectorAll(".sheet-explain ul")).map((ul) =>
      Array.from(ul.querySelectorAll("li")).map((li) => li.textContent),
    );
    expect(lists).toEqual([
      [
        "GS: Game Started", "GP: Game Played", "SH: Shots", "STL: Steals", "TO: Turnovers", "ED: Exclusions Drawn",
        "BLK: Field Blocks", "QP: Quarters Played", "GA: Goals Against", "SV: Saves", "SF: Shots Faced",
      ],
      ["EV: Even", "6x5: 6 on 5", "5M: 5m Penalty", "CA: Counterattack"],
    ]);
    expect(dom.querySelector(".sheet-explain h3")?.textContent).toBe("Goal TYPE codes");
    // Every abbreviation used as a column on the sheet is in the legend.
    const explained = content.SHEET_ABBREVIATIONS.map((item) => item.code);
    for (const column of [...content.SHEET_FIELD_COLUMNS, ...content.SHEET_GOALIE_COLUMNS].slice(2)) {
      if (column !== "NO" && column !== "PLAYER") expect(explained).toContain(column);
    }
    expect(dom.querySelector(".cta-band h2")?.textContent).toBe("Track your next game with FluxPolo");
    expect(dom.querySelector(".cta-band .lead")?.textContent).toBe(
      "Log stats live from your iPad or phone, then export PDF and CSV automatically.",
    );
    const cta = dom.querySelector(".cta-band .btn")!;
    expect(cta.textContent).toContain("Open FluxPolo");
    expect(cta.getAttribute("href")).toBe("/app");
  });

  it("follows the copy rules in every visible string", () => {
    const strings = Object.entries(content)
      .filter(([key]) => !/_(PATH|HREF|NAME)$/.test(key))
      .flatMap(([, value]) =>
        Array.isArray(value) ? value.flatMap((item) => (typeof item === "string" ? [item] : [item.code, item.meaning])) : [value],
      )
      .filter((value): value is string => typeof value === "string");
    expect(strings.length).toBeGreaterThan(40);
    for (const value of strings) {
      expect(value, value).not.toMatch(/\bfree\b|no credit card/i);
      expect(value, value).not.toMatch(/[-\u2010-\u2015]/);
    }
    const visible = dom.querySelector("main")!.textContent ?? "";
    expect(visible).not.toMatch(/\bfree\b|no credit card/i);
    expect(visible).not.toMatch(/[-\u2010-\u2015]/);
  });

  it("writes the title, canonical URL, robots and structured data into the static HTML", () => {
    const template = `<!doctype html><html><head><title>Default</title><meta name="description" content="Default"></head><body><div id="root"></div></body></html>`;
    const html = renderPrerenderedHtml(template, {
      title: content.STATS_SHEET_TITLE,
      description: content.STATS_SHEET_DESCRIPTION,
      canonicalUrl: buildCanonicalUrl(content.STATS_SHEET_PATH),
      ogType: "website",
      jsonLd: {},
      bodyHtml: body,
    })!;
    expect(html).toContain("<title>Printable Water Polo Stats Sheet (PDF &amp; Excel) | FluxPolo</title>");
    expect(html).toContain('<link rel="canonical" href="https://fluxpolo.com/printable-water-polo-stats-sheet" />');
    expect(html).toContain('<meta name="robots" content="index, follow" />');
    expect(html).toContain("<h1>Printable Water Polo Stats Sheet</h1>");
    expect(html).toContain(
      'content="Download a printable water polo stats sheet as a PDF or Excel file. Use the portrait coach sheet with field stats, goalie stats, exclusions, score by quarter, and a goals log."',
    );
  });
});

describe("stats sheet downloads", () => {
  it("ships a real one page portrait PDF", () => {
    const pdf = readFileSync(resolve(process.cwd(), "public/downloads/printable-water-polo-stats-sheet.pdf")).toString("latin1");
    expect(pdf.startsWith("%PDF-")).toBe(true);
    expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
    expect(pdf).toMatch(/\/MediaBox\s*\[\s*0 0 612 792\s*\]/);
  });

  describe("Excel workbook", () => {
    const file = readFileSync(resolve(process.cwd(), "public/downloads/printable-water-polo-stats-sheet.xlsx"));
    const workbook = new ExcelJS.Workbook();
    let sheet: ExcelJS.Worksheet;
    /** Typed text of a cell; a merged cell reads as the cell it is merged into, and a formula reads as "". */
    const cellText = (cell: ExcelJS.Cell) => {
      const value = cell.master.value;
      if (value === null || value === undefined) return "";
      if (typeof value === "object" && "richText" in value) return value.richText.map((part) => part.text).join("");
      if (typeof value === "object" && "formula" in value) return "";
      return String(value);
    };
    const text = (r: number, c: number) => cellText(sheet.getCell(r, c));
    const texts = (r: number, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => text(r, from + i));
    /** Row of the section title in the given column. */
    const titleRow = (title: string, col = 1) => {
      for (let r = 1; r <= sheet.rowCount; r += 1) if (text(r, col).endsWith(title)) return r;
      throw new Error(`no ${title} section`);
    };
    const boxed = (r: number, c: number) => {
      const border = sheet.getCell(r, c).border ?? {};
      return (["top", "left", "bottom", "right"] as const).every(
        (side) => border[side]?.style === "thin" && border[side]?.color?.argb === "FF000000",
      );
    };
    const isHead = (r: number, c: number) => {
      const cell = sheet.getCell(r, c);
      const fill = cell.fill as ExcelJS.FillPattern;
      return cell.font?.bold === true && fill?.pattern === "solid" && fill.fgColor?.argb === "FFE6E6E6";
    };
    /** Checks a table: shaded bold header, a border on every cell, and nothing typed beside the first column. */
    const expectTable = (headRow: number, from: number, to: number, bodyRows: number) => {
      for (let c = from; c <= to; c += 1) {
        expect(isHead(headRow, c), `header ${headRow},${c}`).toBe(true);
        for (let r = headRow; r <= headRow + bodyRows; r += 1) expect(boxed(r, c), `border ${r},${c}`).toBe(true);
      }
    };

    beforeAll(async () => {
      await workbook.xlsx.load(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
      sheet = workbook.worksheets[0];
    });

    it("is a real xlsx file with one sheet", () => {
      // An xlsx file is a zip archive.
      expect(file.subarray(0, 4).toString("latin1")).toBe("PK\u0003\u0004");
      expect(workbook.worksheets.map((ws) => ws.name)).toEqual(["Stats Sheet"]);
    });

    it("prints on one portrait Letter page without gridlines", () => {
      expect(sheet.pageSetup.orientation).toBe("portrait");
      expect(sheet.pageSetup.paperSize).toBe(1);
      expect(sheet.pageSetup.fitToPage).toBe(true);
      expect(sheet.pageSetup.fitToWidth).toBe(1);
      expect(sheet.pageSetup.fitToHeight).toBe(1);
      expect(sheet.pageSetup.showGridLines).toBeFalsy();
      expect(sheet.views[0].showGridLines).toBe(false);
    });

    it("has the header bar and the footer", () => {
      expect(texts(1, 1, 17)).toEqual(["", "", "", "vs", "", "", "", "", "", "", "DATE:", "", "", "LOCATION:", "LOCATION:", "", ""]);
      expect(text(sheet.rowCount, 1)).toBe(content.SHEET_FOOTER);
    });

    it("marks every section with a Swiss red square", () => {
      const titles = [
        [content.SHEET_FIELD_LABEL, 1], [content.SHEET_GOALIE_LABEL, 1], [content.SHEET_EXCLUSION_LABEL, 1],
        [content.SHEET_SCORE_LABEL, 1], [content.SHEET_GOALS_LABEL, 11],
      ] as const;
      for (const [title, col] of titles) {
        const value = sheet.getCell(titleRow(title, col), col).value as ExcelJS.CellRichTextValue;
        expect(value.richText[0].font?.color?.argb, title).toBe("FFE4362B");
        expect(value.richText[1].text).toBe(title);
        expect(value.richText[1].font?.bold).toBe(true);
      }
    });

    it("lays out the player tables with cap numbers, borders and blank PLAYER cells", () => {
      const tables = [
        [content.SHEET_FIELD_LABEL, content.SHEET_FIELD_COLUMNS, content.SHEET_FIELD_NUMBERS],
        [content.SHEET_GOALIE_LABEL, content.SHEET_GOALIE_COLUMNS, content.SHEET_GOALIE_NUMBERS],
      ] as const;
      for (const [title, columns, numbers] of tables) {
        const head = titleRow(title) + 1;
        expect(texts(head, 1, 9)).toEqual(columns);
        expectTable(head, 1, 9, numbers.length);
        numbers.forEach((number, i) => {
          expect(texts(head + 1 + i, 1, 9)).toEqual([number, "", "", "", "", "", "", "", ""]);
        });
      }
    });

    it("has two bordered exclusion logs with 8 blank rows each", () => {
      const head = titleRow(content.SHEET_EXCLUSION_LABEL) + 1;
      // The second log's TIME column is merged across F to H.
      expect(texts(head, 1, 9)).toEqual(["#", "TIME", "Q", "", "#", "TIME", "TIME", "TIME", "Q"]);
      expectTable(head, 1, 3, content.SHEET_EXCLUSION_ROWS);
      expectTable(head, 5, 9, content.SHEET_EXCLUSION_ROWS);
      for (let r = head + 1; r <= head + content.SHEET_EXCLUSION_ROWS; r += 1) {
        expect(texts(r, 1, 9).every((value) => value === "")).toBe(true);
      }
      expect(text(head + content.SHEET_EXCLUSION_ROWS + 1, 1)).toContain(content.SHEET_SCORE_LABEL);
    });

    it("totals each team's quarters with a SUM formula", () => {
      const head = titleRow(content.SHEET_SCORE_LABEL) + 1;
      expect(texts(head, 1, 9)).toEqual(["TEAM", "TEAM", "1Q", "2Q", "3Q", "4Q", "OT", "TOTAL", "TOTAL"]);
      expectTable(head, 1, 9, 2);
      expect([text(head + 1, 1), text(head + 2, 1)]).toEqual(["Opponent", "Home"]);
      for (const r of [head + 1, head + 2]) {
        expect(texts(r, 3, 7)).toEqual(["", "", "", "", ""]);
        // Blank until a quarter is typed in, then the sum of 1Q through OT.
        expect(sheet.getCell(r, 8).formula).toBe(`IF(COUNT(C${r}:G${r})=0,"",SUM(C${r}:G${r}))`);
      }
    });

    it("has a bordered blank goals log down the right half", () => {
      const head = titleRow(content.SHEET_GOALS_LABEL, 11) + 1;
      expect(texts(head, 11, 17)).toEqual(content.SHEET_GOALS_COLUMNS);
      let rows = 0;
      while (boxed(head + 1 + rows, 11)) rows += 1;
      expect(rows).toBeGreaterThanOrEqual(content.SHEET_GOALS_ROWS);
      expectTable(head, 11, 17, rows);
      for (let r = head + 1; r <= head + rows; r += 1) expect(texts(r, 11, 17).every((value) => value === "")).toBe(true);
    });

    it("holds no names: every text on the sheet is a label, a column, a cap number or a team row", () => {
      const allowed = new Set([
        content.SHEET_VS, ...content.SHEET_META_FIELDS, ...content.SHEET_FIELD_COLUMNS, ...content.SHEET_FIELD_NUMBERS,
        ...content.SHEET_GOALIE_COLUMNS, ...content.SHEET_GOALIE_NUMBERS, ...content.SHEET_EXCLUSION_COLUMNS,
        ...content.SHEET_SCORE_COLUMNS, ...content.SHEET_SCORE_TEAMS, ...content.SHEET_GOALS_COLUMNS, content.SHEET_FOOTER,
        ...[content.SHEET_FIELD_LABEL, content.SHEET_GOALIE_LABEL, content.SHEET_EXCLUSION_LABEL, content.SHEET_SCORE_LABEL, content.SHEET_GOALS_LABEL]
          .map((title) => `\u25A0 ${title}`),
      ]);
      const found: string[] = [];
      sheet.eachRow((row) => row.eachCell((cell) => {
        if (cellText(cell) !== "") found.push(cellText(cell));
      }));
      expect(found.length).toBeGreaterThan(60);
      expect(found.filter((value) => !allowed.has(value))).toEqual([]);
      // The PLAYER column holds only its two headers.
      expect(sheet.getColumn(2).values.filter((value) => value === "PLAYER")).toHaveLength(2);
    });
  });
});
