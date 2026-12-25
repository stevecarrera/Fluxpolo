import { useEffect } from "react";
import { createPortal } from "react-dom";
import type { GameSheetData, SheetRow } from "@/lib/cccaaExport";

const PRINT_STYLES = `
#cccaa-print-root { display: none; }
@media print {
  html, body {
    display: block !important;
    overflow: visible !important;
    height: auto !important;
    background: #fff !important;
  }
  body > *:not(#cccaa-print-root) { display: none !important; }
  #cccaa-print-root {
    display: block !important;
    position: static !important;
    width: 100% !important;
  }
  @page { size: portrait; margin: 0.35in; }
}
#cccaa-print-root, #cccaa-print-root * {
  color: #000;
  font-family: Arial, Helvetica, sans-serif;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
#cccaa-print-root table { border-collapse: collapse; width: 100%; }
#cccaa-print-root th, #cccaa-print-root td {
  border: 1px solid #000;
  font-size: 8px;
  line-height: 1.15;
  padding: 1px 2px;
  text-align: center;
  height: 12px;
}
#cccaa-print-root th { background: #e8e8e8; font-weight: bold; }
#cccaa-print-root td.name { text-align: left; }
#cccaa-print-root .section {
  font-size: 9px;
  font-weight: bold;
  text-align: center;
  margin: 6px 0 2px;
  letter-spacing: 0.04em;
}
#cccaa-print-root .hdr { font-size: 10px; margin-bottom: 6px; display: flex; gap: 16px; }
#cccaa-print-root .hdr b { font-weight: bold; }
`;

const MIN_FIELD_ROWS = 22;
const MIN_GOALIE_ROWS = 3;
const MIN_LOG_ROWS = 24;
const MIN_EXCLUSION_ROWS = 6;

function pad<T>(rows: T[], min: number): (T | null)[] {
  const out: (T | null)[] = [...rows];
  while (out.length < min) out.push(null);
  return out;
}

interface Props {
  data: GameSheetData;
  filename?: string;
  onAfterPrint?: () => void;
}

export function CccaaPrintSheet({ data, filename, onAfterPrint }: Props) {
  useEffect(() => {
    const previousTitle = document.title;
    if (filename) {
      document.title = filename;
    }

    // Wait for the export dialog to fully unmount (Radix restores body styles
    // on close) before opening the browser print dialog.
    const timer = window.setTimeout(() => {
      window.print();
      document.title = previousTitle;
      onAfterPrint?.();
    }, 400);

    return () => {
      window.clearTimeout(timer);
      document.title = previousTitle;
    };
  }, [filename, onAfterPrint]);

  const quarters = ["1Q", "2Q", "3Q", "4Q", "OT", "OT"];
  const scoreFor = (values: number[], index: number) =>
    values[index] === undefined ? "" : values[index];

  const teamIndexed = quarters.map((label, i) => {
    const idx = data.quarterLabels.indexOf(i < 4 ? `${i + 1}Q` : `OT${i - 3}`);
    return idx === -1 ? "" : scoreFor(data.teamByQuarter, idx);
  });
  const oppIndexed = quarters.map((label, i) => {
    const idx = data.quarterLabels.indexOf(i < 4 ? `${i + 1}Q` : `OT${i - 3}`);
    return idx === -1 ? "" : scoreFor(data.oppByQuarter, idx);
  });

  const exclusions = pad(data.exclusionRows, MIN_EXCLUSION_ROWS * 2);
  const half = Math.ceil(exclusions.length / 2);
  const exclusionLeft = exclusions.slice(0, half);
  const exclusionRight = exclusions.slice(half);

  const sheet = (
    <div id="cccaa-print-root">
      <style dangerouslySetInnerHTML={{ __html: PRINT_STYLES }} />

      <div className="hdr">
        <span>
          <b>{data.teamName || "—"}</b> vs. <b>{data.opponent || "—"}</b>
        </span>
        <span>
          <b>DATE:</b> {data.date || ""}
        </span>
        <span>
          <b>LOCATION:</b> {data.location || ""}
        </span>
      </div>

      <table>
        <tbody>
          <tr>
            <td style={{ border: "none", verticalAlign: "top", width: "56%", padding: 0 }}>
              <div className="section">FIELD STATS</div>
              <table>
                <thead>
                  <tr>
                    <th style={{ width: "8%" }}>NO</th>
                    <th style={{ width: "34%" }}>PLAYER</th>
                    <th>GS</th>
                    <th>GP</th>
                    <th>SH</th>
                    <th>STL</th>
                    <th>TO</th>
                    <th>ED</th>
                    <th>BLK</th>
                  </tr>
                </thead>
                <tbody>
                  {pad(data.fieldRows as SheetRow[], MIN_FIELD_ROWS).map((row, i) => (
                    <tr key={i}>
                      {Array.from({ length: 9 }).map((_, c) => (
                        <td key={c} className={c === 1 ? "name" : undefined}>
                          {row ? (c > 1 && !row[c] ? "" : String(row[c] ?? "")) : ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </td>
            <td style={{ border: "none", verticalAlign: "top", padding: "0 0 0 8px" }}>
              <div className="section">GOALS</div>
              <table>
                <thead>
                  <tr>
                    <th>TIME</th>
                    <th>QTR</th>
                    <th>#</th>
                    <th>TEAM</th>
                    <th>TYPE</th>
                    <th>AST</th>
                    <th>SCORE</th>
                  </tr>
                </thead>
                <tbody>
                  {pad(data.goalRows as SheetRow[], MIN_LOG_ROWS).map((row, i) => (
                    <tr key={i}>
                      {Array.from({ length: 7 }).map((_, c) => (
                        <td key={c} className={c === 3 ? "name" : undefined}>
                          {row ? String(row[c] ?? "") : ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </td>
          </tr>
        </tbody>
      </table>

      <div className="section">GOALIE STATS</div>
      <table>
        <thead>
          <tr>
            <th style={{ width: "6%" }}>NO</th>
            <th style={{ width: "24%" }}>PLAYER</th>
            <th>GS</th>
            <th>QP</th>
            <th>GA</th>
            <th>SV</th>
            <th>SF</th>
            <th>STL</th>
            <th>TO</th>
          </tr>
        </thead>
        <tbody>
          {pad(data.goalieRows as SheetRow[], MIN_GOALIE_ROWS).map((row, i) => (
            <tr key={i}>
              {Array.from({ length: 9 }).map((c_, c) => (
                <td key={c} className={c === 1 ? "name" : undefined}>
                  {row ? (c > 1 && !row[c] ? "" : String(row[c] ?? "")) : ""}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>


      <div className="section">EXCLUSIONS</div>
      <table>
        <thead>
          <tr>
            <th style={{ width: "8%" }}>#</th>
            <th style={{ width: "25%" }}>TIME</th>
            <th style={{ width: "17%" }}>Q</th>
            <th style={{ width: "8%" }}>#</th>
            <th style={{ width: "25%" }}>TIME</th>
            <th>Q</th>
          </tr>
        </thead>
        <tbody>
          {exclusionLeft.map((left, i) => {
            const right = exclusionRight[i] ?? null;
            return (
              <tr key={i}>
                {[0, 1, 2].map((c) => (
                  <td key={`l${c}`}>{left ? String(left[c] ?? "") : ""}</td>
                ))}
                {[0, 1, 2].map((c) => (
                  <td key={`r${c}`}>{right ? String(right[c] ?? "") : ""}</td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="section">SCORE BY QUARTER</div>
      <table>
        <thead>
          <tr>
            <th style={{ width: "40%" }}>TEAM</th>
            {quarters.map((q, i) => (
              <th key={i}>{q}</th>
            ))}
            <th>TOTAL</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="name">{data.teamName || ""}</td>
            {teamIndexed.map((v, i) => (
              <td key={i}>{v}</td>
            ))}
            <td>{data.teamTotal}</td>
          </tr>
          <tr>
            <td className="name">{data.opponent || "Opponent"}</td>
            {oppIndexed.map((v, i) => (
              <td key={i}>{v}</td>
            ))}
            <td>{data.oppTotal}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );

  return createPortal(sheet, document.body);
}
