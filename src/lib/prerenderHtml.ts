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

function shell(kind: "guides" | "article", main: string, options: SiteShellOptions): string {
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
      `<p class="intro">${escapeHtml(GUIDES_INTRO)}</p></section>` +
      `<section class="guide-section" aria-label="All guides">${list}</section></main>`,
    options,
  );
}
