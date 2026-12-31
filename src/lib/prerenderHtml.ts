// Pure string helpers that turn the built index.html into a per-page HTML file.
// No browser APIs and no path aliases: the build-time prerender imports this file.

import { HEAD_DEFAULTS_ID, JSON_LD_ATTR, MANAGED_META, emptyHeadDefaults, type HeadDefaults } from "./headTags";
import { AUTHOR_NAME, GUIDES_TITLE, serializeJsonLd } from "./seoSchema";
import { CONTACT_LABEL, CONTACT_MAILTO } from "./contact";
import {
  ARROW_RIGHT,
  ARTICLE_BACK_LABEL,
  CTA_BODY,
  CTA_BUTTON_HREF,
  CTA_BUTTON_LABEL,
  CTA_KICKER,
  CTA_TITLE,
  FOOTER_COPY,
  FEATURES_SECTION_ID,
  FOOTER_LINKS,
  GUIDES_EMPTY,
  GUIDES_INTRO,
  GUIDES_KICKER,
  GUIDES_SHEET_LINK_HREF,
  GUIDES_SHEET_LINK_LABEL,
  LOGO_ALT,
  LOGO_HEIGHT,
  LOGO_WIDTH,
  NAV_FEATURES_LABEL,
  NAV_GUIDES_LABEL,
  NAV_LAUNCH_LABEL,
  NAV_PROGRAMS_LABEL,
  PROGRAM_SECTION_ID,
  READ_GUIDE_LABEL,
  SITE_FONTS_ATTR,
  SITE_FONTS_HREF,
  cardNumber,
  formatGuideDate,
  prepareArticleHtml,
} from "./siteContent";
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
} from "./statsSheetContent";

export interface PrerenderPage {
  title: string;
  description: string;
  canonicalUrl: string;
  ogType: "website" | "article";
  jsonLd: unknown;
  /** Trusted HTML for inside the root element. Build it with the render helpers below. */
  bodyHtml: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function unescapeHtml(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const metaPattern = (attr: string, name: string) => new RegExp(`<meta\\s+${attr}="${escapeRegExp(name)}"[^>]*>`, "i");
const CANONICAL_PATTERN = /<link\s+rel="canonical"[^>]*>/i;
const TITLE_PATTERN = /<title>[\s\S]*?<\/title>/i;
const HEAD_END_PATTERN = /<\/head>/i;
const ROOT_PATTERN = /<div id="root">\s*<\/div>/i;

function readAttr(tag: string | undefined, attr: string): string | null {
  const match = tag?.match(new RegExp(`${attr}="([^"]*)"`, "i"));
  return match ? unescapeHtml(match[1]) : null;
}

/** The head values of the untouched index.html, so the app can restore them after leaving a prerendered page. */
export function readHeadDefaults(template: string): HeadDefaults {
  const defaults = emptyHeadDefaults();
  const title = template.match(/<title>([\s\S]*?)<\/title>/i);
  defaults.title = title ? unescapeHtml(title[1].trim()) : null;
  defaults.canonical = readAttr(template.match(CANONICAL_PATTERN)?.[0], "href");
  for (const tag of MANAGED_META) {
    defaults[tag.key] = readAttr(template.match(metaPattern(tag.attr, tag.name))?.[0], "content");
  }
  return defaults;
}

function upsert(html: string, pattern: RegExp, tag: string): string {
  if (pattern.test(html)) return html.replace(pattern, () => tag);
  return html.replace(HEAD_END_PATTERN, () => `  ${tag}\n</head>`);
}

/** Returns the page HTML, or null when the template does not look like the built index.html. */
export function renderPrerenderedHtml(template: string, page: PrerenderPage): string | null {
  if (!ROOT_PATTERN.test(template) || !HEAD_END_PATTERN.test(template) || !TITLE_PATTERN.test(template)) return null;

  const defaults = readHeadDefaults(template);
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  const url = escapeHtml(page.canonicalUrl);

  let html = template.replace(TITLE_PATTERN, () => `<title>${title}</title>`);
  html = upsert(html, CANONICAL_PATTERN, `<link rel="canonical" href="${url}" />`);

  const values: Record<string, string> = {
    description,
    robots: "index, follow",
    "og:title": title,
    "og:description": description,
    "og:url": url,
    "og:type": page.ogType,
    "twitter:title": title,
    "twitter:description": description,
  };
  for (const tag of MANAGED_META) {
    const value = values[tag.name];
    if (value === undefined || value === "") continue;
    html = upsert(html, metaPattern(tag.attr, tag.name), `<meta ${tag.attr}="${tag.name}" content="${value}" />`);
  }

  const extra = [
    // The same font stylesheet the app adds, so the page is styled before JavaScript runs.
    `<link rel="stylesheet" href="${escapeHtml(SITE_FONTS_HREF)}" ${SITE_FONTS_ATTR} />`,
    `<script type="application/json" id="${HEAD_DEFAULTS_ID}">${serializeJsonLd(defaults)}</script>`,
    `<script type="application/ld+json" ${JSON_LD_ATTR}>${serializeJsonLd(page.jsonLd)}</script>`,
  ];
  html = html.replace(HEAD_END_PATTERN, () => `  ${extra.join("\n  ")}\n</head>`);
  return html.replace(ROOT_PATTERN, () => `<div id="root">${page.bodyHtml}</div>`);
}

/** Options shared by the page bodies. logoSrc is the built URL of the black FLUX logo. */
export interface SiteShellOptions {
  logoSrc?: string | null;
}

const CONTACT_LINK = (className: string) =>
  `<a class="${className}" href="${escapeHtml(CONTACT_MAILTO)}">${escapeHtml(CONTACT_LABEL)}</a>`;

function logoImg(className: string, logoSrc: string | null | undefined): string {
  const cls = className ? ` class="${className}"` : "";
  if (!logoSrc) return `<span class="${`${className} logo-text`.trim()}">${LOGO_ALT}</span>`;
  return `<img${cls} src="${escapeHtml(logoSrc)}" alt="${LOGO_ALT}" width="${LOGO_WIDTH}" height="${LOGO_HEIGHT}" />`;
}

/**
 * Same markup as the SiteHeader component away from the homepage: Features and For Programs
 * point at the homepage sections. Contact Steve is a plain mailto link until the app loads.
 */
export function renderSiteHeader(options: SiteShellOptions = {}): string {
  return (
    `<header class="site-nav">` +
    `<a class="logo-link" href="/">${logoImg("logo", options.logoSrc)}</a>` +
    `<nav aria-label="Main">` +
    `<a href="/#${FEATURES_SECTION_ID}">${escapeHtml(NAV_FEATURES_LABEL)}</a>` +
    `<a class="programs" href="/#${PROGRAM_SECTION_ID}">${escapeHtml(NAV_PROGRAMS_LABEL)}</a>` +
    `<a class="guides" href="/learn">${escapeHtml(NAV_GUIDES_LABEL)}</a>` +
    CONTACT_LINK("contact") +
    `<a class="launch" href="/app">${escapeHtml(NAV_LAUNCH_LABEL)} <span>${ARROW_RIGHT}</span></a>` +
    `</nav></header>`
  );
}

/** Same markup as the SiteFooter component with its Contact Steve link. */
export function renderSiteFooter(options: SiteShellOptions = {}): string {
  const links = FOOTER_LINKS.map((link) => `<a href="${link.href}">${escapeHtml(link.label)}</a>`).join("");
  return (
    `<footer class="fp-foot">${logoImg("", options.logoSrc)}` +
    `<div class="foot-meta mono"><span>${escapeHtml(FOOTER_COPY)}</span>` +
    `<nav class="foot-links" aria-label="Footer">${links}${CONTACT_LINK("contact")}</nav>` +
    `</div></footer>`
  );
}

/** Same markup as the ArticleCta component. */
export function renderArticleCta(): string {
  return (
    `<section class="cta-band" aria-labelledby="fp-article-cta-title"><div class="inner">` +
    `<div class="k mono"><span class="sq"></span>${escapeHtml(CTA_KICKER)}</div>` +
    `<h2 id="fp-article-cta-title">${escapeHtml(CTA_TITLE)}</h2>` +
    `<p class="lead">${escapeHtml(CTA_BODY)}</p>` +
    `<div class="ctas">` +
    `<a class="btn primary" href="${CTA_BUTTON_HREF}">${escapeHtml(CTA_BUTTON_LABEL)} <span class="arr">${ARROW_RIGHT}</span></a>` +
    CONTACT_LINK("btn secondary") +
    `</div></div></section>`
  );
}

function shell(kind: "guides" | "article" | "stats-sheet", main: string, options: SiteShellOptions): string {
  return `<div class="fp-site" data-fp-prerendered="${kind}">${renderSiteHeader(options)}${main}${renderSiteFooter(options)}</div>`;
}

/** Article page body, same markup as ArticleLayout with ArticleContent. contentHtml must already be sanitized. */
export function renderArticleBody(
  post: { title: string; publishedAt?: string | null; contentHtml: string },
  options: SiteShellOptions = {},
): string {
  const date = formatGuideDate(post.publishedAt);
  const time = date ? `<time datetime="${escapeHtml(post.publishedAt ?? "")}">${escapeHtml(date)}</time>` : "";
  return shell(
    "article",
    `<main class="article-main"><div class="article-wrap">` +
      `<a class="crumb mono" href="/learn">${escapeHtml(ARTICLE_BACK_LABEL)}</a>` +
      `<article class="article"><h1>${escapeHtml(post.title)}</h1>` +
      `<p class="byline mono">${time}<span class="by">by ${escapeHtml(AUTHOR_NAME)}</span></p>` +
      `<div class="article-body">${prepareArticleHtml(post.contentHtml)}</div></article>` +
      `</div>${renderArticleCta()}</main>`,
    options,
  );
}

/** Guides list page body, same markup as the GuidesIndex component. */
export function renderGuidesIndexBody(
  posts: { slug: string; title: string; description?: string | null }[],
  options: SiteShellOptions = {},
): string {
  const cards = posts
    .map(
      (post, index) =>
        `<article class="guide-card"><a href="/learn/${encodeURIComponent(post.slug)}">` +
        `<div class="num mono"><b>${cardNumber(index)}</b><i></i></div>` +
        `<h2>${escapeHtml(post.title)}</h2>` +
        (post.description ? `<p>${escapeHtml(post.description)}</p>` : "") +
        `<span class="more mono">${escapeHtml(READ_GUIDE_LABEL)} <span>${ARROW_RIGHT}</span></span>` +
        `</a></article>`,
    )
    .join("");
  const list = cards ? `<div class="guide-grid">${cards}</div>` : `<p class="guide-empty mono">${escapeHtml(GUIDES_EMPTY)}</p>`;
  return shell(
    "guides",
    `<main class="guides-main"><section class="page-head">` +
      `<div class="k mono"><span class="sq"></span>${escapeHtml(GUIDES_KICKER)}</div>` +
      `<h1>${escapeHtml(GUIDES_TITLE)}</h1>` +
      `<p class="intro">${escapeHtml(GUIDES_INTRO)}</p>` +
      `<a class="head-link mono" href="${GUIDES_SHEET_LINK_HREF}">${escapeHtml(GUIDES_SHEET_LINK_LABEL)} <span>${ARROW_RIGHT}</span></a>` +
      `</section>` +
      `<section class="guide-section" aria-label="All guides">${list}</section></main>`,
    options,
  );
}

const repeat = (count: number, html: string) => Array.from({ length: count }, () => html).join("");
const blankCells = (count: number) => Array.from({ length: count }, () => "");

function sheetLabel(label: string): string {
  return `<div class="sheet-label">${escapeHtml(label)}</div>`;
}

/** firstCells holds the first cell of each row: a cap number, a team, or "" for a blank row. */
function sheetTable(kind: string, columns: string[], firstCells: string[]): string {
  const head = columns.map((column) => `<th scope="col">${escapeHtml(column)}</th>`).join("");
  const body = firstCells
    .map((first) => `<tr><td>${escapeHtml(first)}</td>${repeat(columns.length - 1, "<td></td>")}</tr>`)
    .join("");
  return `<table class="sheet-table ${kind}"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

function sheetCodeList(codes: SheetCode[]): string {
  return `<ul>${codes.map((item) => `<li><b>${escapeHtml(item.code)}:</b> ${escapeHtml(item.meaning)}</li>`).join("")}</ul>`;
}

function ncaaField(label: string): string {
  return `<div class="ncaa-field"><span>${escapeHtml(label)}</span><i></i></div>`;
}

function ncaaBoxes(count: number, shadedLast = false): string {
  const boxes = Array.from({ length: count }, (_, index) =>
    `<i class="ncaa-box${shadedLast && index === count - 1 ? " ncaa-shaded" : ""}"></i>`,
  ).join("");
  return `<div class="ncaa-boxes">${boxes}</div>`;
}

function ncaaRoster(color: string, label: string): string {
  const capHeader = `<th rowspan="2" scope="col" class="ncaa-cap">${NCAA_CAP_LETTERS.map((letter) => `<span>${letter}</span>`).join("")}</th>`;
  const body = NCAA_CAPS.map((cap) =>
    `<tr class="ncaa-roster-row${cap === "1A" ? " ncaa-goalie-divider" : ""}"><td>${cap}</td><td></td><td></td>` +
    `${repeat(NCAA_PERIODS.length, "<td></td>")}${repeat(NCAA_PERSONAL_FOUL_BOXES, "<td></td>")}<td></td><td>${cap}</td></tr>`,
  ).join("");
  const notation = color === NCAA_TEAM_COLORS[0] ? NCAA_GOAL_NOTATION : NCAA_FOUL_NOTATION;
  return `<div class="ncaa-roster-block"><table class="sheet-table ncaa-roster-table" aria-label="${escapeHtml(label)}"><thead><tr>` +
    `${capHeader}<th rowspan="2" scope="col">${escapeHtml(NCAA_NAME_LABEL)}</th><th rowspan="2" scope="col">${escapeHtml(NCAA_ATT_LABEL)}</th>` +
    `<th colspan="${NCAA_PERIODS.length}" scope="colgroup">${escapeHtml(NCAA_GOALS_BY_PERIOD_LABEL)}</th>` +
    `<th colspan="${NCAA_PERSONAL_FOUL_BOXES}" scope="colgroup">${escapeHtml(NCAA_PERSONAL_FOULS_LABEL)}</th>` +
    `<th rowspan="2" scope="col">${escapeHtml(NCAA_NOTE_LABEL)}</th>${capHeader}</tr><tr>` +
    `${NCAA_PERIODS.map((period) => `<th scope="col">${escapeHtml(period)}</th>`).join("")}${repeat(NCAA_PERSONAL_FOUL_BOXES, `<th scope="col"></th>`)}</tr></thead><tbody>${body}</tbody></table>` +
    `<div class="ncaa-subrow"><span>${escapeHtml(NCAA_SPRINT_LABEL)}</span>${ncaaBoxes(NCAA_SPRINT_BOXES)}</div>` +
    `<div class="ncaa-subrow"><span>${escapeHtml(NCAA_TIMEOUTS_LABEL)}</span>${ncaaBoxes(NCAA_TIMEOUT_BOXES, true)}</div>` +
    `<div class="ncaa-subrow"><span>${escapeHtml(NCAA_THIRTY_LABEL)}</span>${ncaaBoxes(NCAA_THIRTY_BOXES)}</div>` +
    `<div class="ncaa-notation">${notation.map((line, index) => `<p class="${index === 0 ? "ncaa-notation-title" : "ncaa-notation-line"}">${escapeHtml(line)}</p>`).join("")}</div></div>`;
}

function ncaaLog(rows: number): string {
  const head = NCAA_LOG_COLUMNS.map((column) => `<th scope="col">${escapeHtml(column)}</th>`).join("");
  const body = repeat(rows, `<tr>${repeat(NCAA_LOG_COLUMNS.length, "<td></td>")}</tr>`);
  return `<table class="sheet-table ncaa-log-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

function ncaaResults(): string {
  const head = NCAA_RESULTS_COLUMNS.map((column) => `<th scope="col">${escapeHtml(column)}</th>`).join("");
  const body = NCAA_RESULTS_ROWS.map((row) =>
    `<tr class="ncaa-result-row${row === "Total" ? " ncaa-total" : ""}"><td>${escapeHtml(row)}</td><td></td><td></td></tr>`,
  ).join("");
  return `<table class="sheet-table ncaa-results"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

function ncaaSheetPreview(): string {
  const leftFields = NCAA_HEADER_LEFT_FIELDS.map(ncaaField).join("");
  const rightFields = NCAA_HEADER_RIGHT_FIELDS.map(ncaaField).join("");
  const teams = NCAA_TEAM_COLORS.map((color) =>
    `<div class="ncaa-team"><span>${escapeHtml(NCAA_TEAM_LABEL)}</span><i></i><span>${escapeHtml(NCAA_CAP_COLOR_LABEL)}</span><strong>${escapeHtml(color)}</strong></div>`,
  ).join("");
  const rosters = NCAA_TEAM_COLORS.map((color, index) => ncaaRoster(color, NCAA_ROSTER_LABELS[index])).join("");
  const logs = NCAA_LOG_ROWS.map((rows, index) =>
    `<div class="ncaa-log-block">${ncaaLog(rows)}${index === 3 ?
      `<div class="ncaa-bottom">${ncaaResults()}<div class="ncaa-referees">${NCAA_REFEREE_LINES.map((line) => `<div class="ncaa-referee"><span>${escapeHtml(line)}</span><i></i></div>`).join("")}</div></div>` : ""}</div>`,
  ).join("");
  return `<div class="sheet-scroll" role="region" aria-label="${escapeHtml(NCAA_PREVIEW_LABEL)}" tabindex="0"><div class="sheet-paper ncaa-sheet-paper">` +
    `<div class="ncaa-head"><div class="ncaa-head-group">${leftFields}</div><div class="ncaa-title">${escapeHtml(NCAA_HEADER_TITLE)}</div><div class="ncaa-head-group">${rightFields}</div></div>` +
    `<div class="ncaa-team-row">${teams}</div><div class="ncaa-rosters">${rosters}</div><div class="ncaa-logs">${logs}</div>` +
    `<div class="sheet-foot">${escapeHtml(SHEET_FOOTER)}</div></div></div>`;
}

/** Printable stats sheet page body, same markup as the StatsSheet component. */
export function renderStatsSheetBody(options: SiteShellOptions = {}): string {
  const meta = SHEET_META_FIELDS.map(
    (field) => `<div class="sheet-field"><span>${escapeHtml(field)}</span><i></i></div>`,
  ).join("");
  return shell(
    "stats-sheet",
    `<main class="sheet-main"><section class="page-head">` +
      `<div class="k mono"><span class="sq"></span>${escapeHtml(STATS_SHEET_KICKER)}</div>` +
      `<h1>${escapeHtml(STATS_SHEET_H1)}</h1>` +
      `<p class="intro">${escapeHtml(STATS_SHEET_INTRO)}</p></section>` +
      `<section class="sheet-section ncaa-sheet-section" aria-labelledby="fp-ncaa-sheet-title">` +
      `<h2 id="fp-ncaa-sheet-title">${escapeHtml(NCAA_SHEET_TITLE)}</h2>` +
      `<p class="sheet-section-intro">${escapeHtml(NCAA_SHEET_INTRO)}</p>` +
      `<div class="sheet-actions">` +
      `<a class="btn primary" href="${NCAA_PDF_HREF}" download="${NCAA_PDF_NAME}">${escapeHtml(NCAA_PDF_LABEL)}</a>` +
      `<a class="btn secondary" href="${NCAA_XLSX_HREF}" download="${NCAA_XLSX_NAME}">${escapeHtml(NCAA_XLSX_LABEL)}</a>` +
      `</div>${ncaaSheetPreview()}</section>` +
      `<section class="sheet-section" aria-labelledby="fp-coach-sheet-title">` +
      `<h2 id="fp-coach-sheet-title">${escapeHtml(COACH_SHEET_TITLE)}</h2>` +
      `<p class="sheet-section-intro">${escapeHtml(COACH_SHEET_INTRO)}</p>` +
      `<div class="sheet-actions">` +
      `<a class="btn primary" href="${STATS_SHEET_PDF_HREF}" download="${STATS_SHEET_PDF_NAME}">${escapeHtml(STATS_SHEET_PDF_LABEL)}</a>` +
      `<a class="btn secondary" href="${escapeHtml(STATS_SHEET_XLSX_HREF)}" download="${escapeHtml(STATS_SHEET_XLSX_NAME)}">${escapeHtml(STATS_SHEET_XLSX_LABEL)}</a>` +
      `</div></section>` +
      `<section class="sheet-section" aria-labelledby="fp-sheet-preview-title">` +
      `<h2 id="fp-sheet-preview-title">${escapeHtml(SHEET_PREVIEW_TITLE)}</h2>` +
      `<div class="sheet-scroll" role="region" aria-label="${escapeHtml(SHEET_PREVIEW_LABEL)}" tabindex="0"><div class="sheet-paper">` +
      `<div class="sheet-bar"><div class="sheet-vs"><i></i><span>${escapeHtml(SHEET_VS)}</span><i></i></div>` +
      `<div class="sheet-meta">${meta}</div></div>` +
      `<div class="sheet-halves"><div class="sheet-half">` +
      sheetLabel(SHEET_FIELD_LABEL) +
      sheetTable("sheet-players", SHEET_FIELD_COLUMNS, SHEET_FIELD_NUMBERS) +
      sheetLabel(SHEET_GOALIE_LABEL) +
      sheetTable("sheet-players", SHEET_GOALIE_COLUMNS, SHEET_GOALIE_NUMBERS) +
      sheetLabel(SHEET_EXCLUSION_LABEL) +
      `<div class="sheet-pair">${repeat(SHEET_EXCLUSION_LOGS, sheetTable("sheet-log", SHEET_EXCLUSION_COLUMNS, blankCells(SHEET_EXCLUSION_ROWS)))}</div>` +
      sheetLabel(SHEET_SCORE_LABEL) +
      sheetTable("sheet-score", SHEET_SCORE_COLUMNS, SHEET_SCORE_TEAMS) +
      `</div><div class="sheet-half">` +
      sheetLabel(SHEET_GOALS_LABEL) +
      sheetTable("sheet-goals", SHEET_GOALS_COLUMNS, blankCells(SHEET_GOALS_ROWS)) +
      `</div></div>` +
      `<div class="sheet-foot">${escapeHtml(SHEET_FOOTER)}</div>` +
      `</div></div></section>` +
      `<section class="sheet-section sheet-explain" aria-labelledby="fp-sheet-legend-title">` +
      `<h2 id="fp-sheet-legend-title">${escapeHtml(SHEET_LEGEND_TITLE)}</h2>` +
      `<div class="sheet-defs"><div class="sheet-def wide">${sheetCodeList(SHEET_ABBREVIATIONS)}</div>` +
      `<div class="sheet-def"><h3 class="mono">${escapeHtml(SHEET_TYPE_CODES_LABEL)}</h3>${sheetCodeList(SHEET_TYPE_CODES)}</div></div>` +
      `</section>` +
      `<section class="cta-band" aria-labelledby="fp-sheet-cta-title"><div class="inner">` +
      `<div class="k mono"><span class="sq"></span>${escapeHtml(SHEET_CTA_KICKER)}</div>` +
      `<h2 id="fp-sheet-cta-title">${escapeHtml(SHEET_CTA_TITLE)}</h2>` +
      `<p class="lead">${escapeHtml(SHEET_CTA_BODY)}</p>` +
      `<div class="ctas"><a class="btn primary" href="${SHEET_CTA_BUTTON_HREF}">${escapeHtml(SHEET_CTA_BUTTON_LABEL)} <span class="arr">${ARROW_RIGHT}</span></a></div>` +
      `</div></section></main>`,
    options,
  );
}
