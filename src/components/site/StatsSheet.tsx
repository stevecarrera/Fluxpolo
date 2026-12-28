import { Link } from "react-router-dom";
import { ARROW_RIGHT } from "@/lib/siteContent";
import {
  SHEET_ABBREVIATIONS,
  SHEET_CTA_BODY,
  SHEET_CTA_BUTTON_HREF,
  SHEET_CTA_BUTTON_LABEL,
  SHEET_CTA_KICKER,
  SHEET_CTA_TITLE,
  SHEET_EXCLUSION_COLUMNS,
  SHEET_EXCLUSION_LABEL,
  SHEET_EXCLUSION_LOGS,
  SHEET_EXCLUSION_ROWS,
  SHEET_FIELD_COLUMNS,
  SHEET_FIELD_LABEL,
  SHEET_FIELD_NUMBERS,
  SHEET_FOOTER,
  SHEET_GOALIE_COLUMNS,
  SHEET_GOALIE_LABEL,
  SHEET_GOALIE_NUMBERS,
  SHEET_GOALS_COLUMNS,
  SHEET_GOALS_LABEL,
  SHEET_GOALS_ROWS,
  SHEET_LEGEND_TITLE,
  SHEET_META_FIELDS,
  SHEET_PREVIEW_LABEL,
  SHEET_PREVIEW_TITLE,
  SHEET_SCORE_COLUMNS,
  SHEET_SCORE_LABEL,
  SHEET_SCORE_TEAMS,
  SHEET_TYPE_CODES,
  SHEET_TYPE_CODES_LABEL,
  SHEET_VS,
  STATS_SHEET_H1,
  STATS_SHEET_INTRO,
  STATS_SHEET_KICKER,
  STATS_SHEET_PDF_HREF,
  STATS_SHEET_PDF_LABEL,
  STATS_SHEET_PDF_NAME,
  STATS_SHEET_XLSX_HREF,
  STATS_SHEET_XLSX_LABEL,
  STATS_SHEET_XLSX_NAME,
  type SheetCode,
} from "@/lib/statsSheetContent";
import "./site.css";

const blanks = (count: number) => Array.from({ length: count }, () => "");

/** One sheet table. firstCells holds the first cell of each row: a cap number, a team, or "" for a blank row. */
function SheetTable({ kind, columns, firstCells }: { kind: string; columns: string[]; firstCells: string[] }) {
  return (
    <table className={`sheet-table ${kind}`}>
      <thead>
        <tr>
          {columns.map((column) => (
            <th scope="col" key={column}>{column}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {firstCells.map((first, row) => (
          <tr key={row}>
            {columns.map((column, index) => (
              <td key={column}>{index === 0 ? first : ""}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function CodeList({ codes }: { codes: SheetCode[] }) {
  return (
    <ul>
      {codes.map((item) => (
        <li key={item.code}>
          <b>{`${item.code}:`}</b>
          {` ${item.meaning}`}
        </li>
      ))}
    </ul>
  );
}

/**
 * Main area of the printable stats sheet page. Mirrored by renderStatsSheetBody in
 * src/lib/prerenderHtml.ts. Both downloads are static files in public/downloads.
 */
export function StatsSheet() {
  return (
    <main className="sheet-main">
      <section className="page-head">
        <div className="k mono">
          <span className="sq" />
          {STATS_SHEET_KICKER}
        </div>
        <h1>{STATS_SHEET_H1}</h1>
        <p className="intro">{STATS_SHEET_INTRO}</p>
        <div className="sheet-actions">
          <a className="btn primary" href={STATS_SHEET_PDF_HREF} download={STATS_SHEET_PDF_NAME}>
            {STATS_SHEET_PDF_LABEL}
          </a>
          <a className="btn secondary" href={STATS_SHEET_XLSX_HREF} download={STATS_SHEET_XLSX_NAME}>
            {STATS_SHEET_XLSX_LABEL}
          </a>
        </div>
      </section>

      <section className="sheet-section" aria-labelledby="fp-sheet-preview-title">
        <h2 id="fp-sheet-preview-title">{SHEET_PREVIEW_TITLE}</h2>
        <div className="sheet-scroll" role="region" aria-label={SHEET_PREVIEW_LABEL} tabIndex={0}>
          <div className="sheet-paper">
            <div className="sheet-bar">
              <div className="sheet-vs">
                <i />
                <span>{SHEET_VS}</span>
                <i />
              </div>
              <div className="sheet-meta">
                {SHEET_META_FIELDS.map((field) => (
                  <div className="sheet-field" key={field}>
                    <span>{field}</span>
                    <i />
                  </div>
                ))}
              </div>
            </div>
            <div className="sheet-halves">
              <div className="sheet-half">
                <div className="sheet-label">{SHEET_FIELD_LABEL}</div>
                <SheetTable kind="sheet-players" columns={SHEET_FIELD_COLUMNS} firstCells={SHEET_FIELD_NUMBERS} />
                <div className="sheet-label">{SHEET_GOALIE_LABEL}</div>
                <SheetTable kind="sheet-players" columns={SHEET_GOALIE_COLUMNS} firstCells={SHEET_GOALIE_NUMBERS} />
                <div className="sheet-label">{SHEET_EXCLUSION_LABEL}</div>
                <div className="sheet-pair">
                  {blanks(SHEET_EXCLUSION_LOGS).map((_, log) => (
                    <SheetTable key={log} kind="sheet-log" columns={SHEET_EXCLUSION_COLUMNS} firstCells={blanks(SHEET_EXCLUSION_ROWS)} />
                  ))}
                </div>
                <div className="sheet-label">{SHEET_SCORE_LABEL}</div>
                <SheetTable kind="sheet-score" columns={SHEET_SCORE_COLUMNS} firstCells={SHEET_SCORE_TEAMS} />
              </div>
              <div className="sheet-half">
                <div className="sheet-label">{SHEET_GOALS_LABEL}</div>
                <SheetTable kind="sheet-goals" columns={SHEET_GOALS_COLUMNS} firstCells={blanks(SHEET_GOALS_ROWS)} />
              </div>
            </div>
            <div className="sheet-foot">{SHEET_FOOTER}</div>
          </div>
        </div>
      </section>

      <section className="sheet-section sheet-explain" aria-labelledby="fp-sheet-legend-title">
        <h2 id="fp-sheet-legend-title">{SHEET_LEGEND_TITLE}</h2>
        <div className="sheet-defs">
          <div className="sheet-def wide">
            <CodeList codes={SHEET_ABBREVIATIONS} />
          </div>
          <div className="sheet-def">
            <h3 className="mono">{SHEET_TYPE_CODES_LABEL}</h3>
            <CodeList codes={SHEET_TYPE_CODES} />
          </div>
        </div>
      </section>

      <section className="cta-band" aria-labelledby="fp-sheet-cta-title">
        <div className="inner">
          <div className="k mono">
            <span className="sq" />
            {SHEET_CTA_KICKER}
          </div>
          <h2 id="fp-sheet-cta-title">{SHEET_CTA_TITLE}</h2>
          <p className="lead">{SHEET_CTA_BODY}</p>
          <div className="ctas">
            <Link className="btn primary" to={SHEET_CTA_BUTTON_HREF}>
              {`${SHEET_CTA_BUTTON_LABEL} `}
              <span className="arr">{ARROW_RIGHT}</span>
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
