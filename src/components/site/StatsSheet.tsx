import { Link } from "react-router-dom";
import { ARROW_RIGHT } from "@/lib/siteContent";
import {
  COACH_SHEET_INTRO,
  COACH_SHEET_TITLE,
  NCAA_ATT_LABEL,
  NCAA_CAP_COLOR_LABEL,
  NCAA_CAP_LETTERS,
  NCAA_CAPS,
  NCAA_FOUL_NOTATION,
  NCAA_GOAL_NOTATION,
  NCAA_GOALS_BY_PERIOD_LABEL,
  NCAA_HEADER_LEFT_FIELDS,
  NCAA_HEADER_RIGHT_FIELDS,
  NCAA_HEADER_TITLE,
  NCAA_LOG_COLUMNS,
  NCAA_LOG_ROWS,
  NCAA_NAME_LABEL,
  NCAA_NOTE_LABEL,
  NCAA_PDF_HREF,
  NCAA_PDF_LABEL,
  NCAA_PDF_NAME,
  NCAA_PERIODS,
  NCAA_PERSONAL_FOUL_BOXES,
  NCAA_PERSONAL_FOULS_LABEL,
  NCAA_PREVIEW_LABEL,
  NCAA_REFEREE_LINES,
  NCAA_RESULTS_COLUMNS,
  NCAA_RESULTS_ROWS,
  NCAA_ROSTER_LABELS,
  NCAA_SHEET_INTRO,
  NCAA_SHEET_TITLE,
  NCAA_SPRINT_BOXES,
  NCAA_SPRINT_LABEL,
  NCAA_TEAM_COLORS,
  NCAA_TEAM_LABEL,
  NCAA_THIRTY_BOXES,
  NCAA_THIRTY_LABEL,
  NCAA_TIMEOUT_BOXES,
  NCAA_TIMEOUTS_LABEL,
  NCAA_XLSX_HREF,
  NCAA_XLSX_LABEL,
  NCAA_XLSX_NAME,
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

function NcaaField({ label }: { label: string }) {
  return <div className="ncaa-field"><span>{label}</span><i /></div>;
}

function NcaaBoxes({ count, shadedLast = false }: { count: number; shadedLast?: boolean }) {
  return (
    <div className="ncaa-boxes">
      {blanks(count).map((_, index) => (
        <i className={`ncaa-box${shadedLast && index === count - 1 ? " ncaa-shaded" : ""}`} key={index} />
      ))}
    </div>
  );
}

function NcaaRoster({ color, label }: { color: string; label: string }) {
  const notation = color === NCAA_TEAM_COLORS[0] ? NCAA_GOAL_NOTATION : NCAA_FOUL_NOTATION;
  return (
    <div className="ncaa-roster-block">
      <table className="sheet-table ncaa-roster-table" aria-label={label}>
        <thead>
          <tr>
            <th rowSpan={2} scope="col" className="ncaa-cap">
              {NCAA_CAP_LETTERS.map((letter) => <span key={letter}>{letter}</span>)}
            </th>
            <th rowSpan={2} scope="col">{NCAA_NAME_LABEL}</th>
            <th rowSpan={2} scope="col">{NCAA_ATT_LABEL}</th>
            <th colSpan={NCAA_PERIODS.length} scope="colgroup">{NCAA_GOALS_BY_PERIOD_LABEL}</th>
            <th colSpan={NCAA_PERSONAL_FOUL_BOXES} scope="colgroup">{NCAA_PERSONAL_FOULS_LABEL}</th>
            <th rowSpan={2} scope="col">{NCAA_NOTE_LABEL}</th>
            <th rowSpan={2} scope="col" className="ncaa-cap">
              {NCAA_CAP_LETTERS.map((letter) => <span key={letter}>{letter}</span>)}
            </th>
          </tr>
          <tr>
            {NCAA_PERIODS.map((period) => <th scope="col" key={period}>{period}</th>)}
            {blanks(NCAA_PERSONAL_FOUL_BOXES).map((_, index) => <th scope="col" key={`foul-${index}`} />)}
          </tr>
        </thead>
        <tbody>
          {NCAA_CAPS.map((cap) => (
            <tr className={`ncaa-roster-row${cap === "1A" ? " ncaa-goalie-divider" : ""}`} key={cap}>
              <td>{cap}</td>
              <td />
              <td />
              {NCAA_PERIODS.map((period) => <td key={period} />)}
              {blanks(NCAA_PERSONAL_FOUL_BOXES).map((_, index) => <td key={`foul-${index}`} />)}
              <td />
              <td>{cap}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="ncaa-subrow"><span>{NCAA_SPRINT_LABEL}</span><NcaaBoxes count={NCAA_SPRINT_BOXES} /></div>
      <div className="ncaa-subrow"><span>{NCAA_TIMEOUTS_LABEL}</span><NcaaBoxes count={NCAA_TIMEOUT_BOXES} shadedLast /></div>
      <div className="ncaa-subrow"><span>{NCAA_THIRTY_LABEL}</span><NcaaBoxes count={NCAA_THIRTY_BOXES} /></div>
      <div className="ncaa-notation">
        {notation.map((line, index) => <p className={index === 0 ? "ncaa-notation-title" : "ncaa-notation-line"} key={line}>{line}</p>)}
      </div>
    </div>
  );
}

function NcaaLog({ rows }: { rows: number }) {
  return (
    <table className="sheet-table ncaa-log-table">
      <thead><tr>{NCAA_LOG_COLUMNS.map((column) => <th scope="col" key={column}>{column}</th>)}</tr></thead>
      <tbody>
        {blanks(rows).map((_, row) => (
          <tr key={row}>{NCAA_LOG_COLUMNS.map((column) => <td key={column} />)}</tr>
        ))}
      </tbody>
    </table>
  );
}

function NcaaResults() {
  return (
    <table className="sheet-table ncaa-results">
      <thead><tr>{NCAA_RESULTS_COLUMNS.map((column) => <th scope="col" key={column}>{column}</th>)}</tr></thead>
      <tbody>
        {NCAA_RESULTS_ROWS.map((row) => (
          <tr className={`ncaa-result-row${row === "Total" ? " ncaa-total" : ""}`} key={row}>
            <td>{row}</td><td /><td />
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function NcaaSheetPreview() {
  return (
    <div className="sheet-scroll" role="region" aria-label={NCAA_PREVIEW_LABEL} tabIndex={0}>
      <div className="sheet-paper ncaa-sheet-paper">
        <div className="ncaa-head">
          <div className="ncaa-head-group">{NCAA_HEADER_LEFT_FIELDS.map((field) => <NcaaField key={field} label={field} />)}</div>
          <div className="ncaa-title">{NCAA_HEADER_TITLE}</div>
          <div className="ncaa-head-group">{NCAA_HEADER_RIGHT_FIELDS.map((field) => <NcaaField key={field} label={field} />)}</div>
        </div>
        <div className="ncaa-team-row">
          {NCAA_TEAM_COLORS.map((color) => (
            <div className="ncaa-team" key={color}>
              <span>{NCAA_TEAM_LABEL}</span><i /><span>{NCAA_CAP_COLOR_LABEL}</span><strong>{color}</strong>
            </div>
          ))}
        </div>
        <div className="ncaa-rosters">
          {NCAA_TEAM_COLORS.map((color, index) => <NcaaRoster color={color} label={NCAA_ROSTER_LABELS[index]} key={color} />)}
        </div>
        <div className="ncaa-logs">
          {NCAA_LOG_ROWS.map((rows, index) => (
            <div className="ncaa-log-block" key={index}>
              <NcaaLog rows={rows} />
              {index === 3 && (
                <div className="ncaa-bottom">
                  <NcaaResults />
                  <div className="ncaa-referees">
                    {NCAA_REFEREE_LINES.map((line) => <div className="ncaa-referee" key={line}><span>{line}</span><i /></div>)}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="sheet-foot">{SHEET_FOOTER}</div>
      </div>
    </div>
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
      </section>

      <section className="sheet-section ncaa-sheet-section" aria-labelledby="fp-ncaa-sheet-title">
        <h2 id="fp-ncaa-sheet-title">{NCAA_SHEET_TITLE}</h2>
        <p className="sheet-section-intro">{NCAA_SHEET_INTRO}</p>
        <div className="sheet-actions">
          <a className="btn primary" href={NCAA_PDF_HREF} download={NCAA_PDF_NAME}>{NCAA_PDF_LABEL}</a>
          <a className="btn secondary" href={NCAA_XLSX_HREF} download={NCAA_XLSX_NAME}>{NCAA_XLSX_LABEL}</a>
        </div>
        <NcaaSheetPreview />
      </section>

      <section className="sheet-section" aria-labelledby="fp-coach-sheet-title">
        <h2 id="fp-coach-sheet-title">{COACH_SHEET_TITLE}</h2>
        <p className="sheet-section-intro">{COACH_SHEET_INTRO}</p>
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
