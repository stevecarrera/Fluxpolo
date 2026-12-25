import { SITE_URL } from "./seoSchema";

export interface SitemapPost {
  slug: string;
  published_at: string | null;
}

const URLSET_OPEN_PATTERN = /<urlset\b[^>]*>/i;
const URLSET_CLOSE_PATTERN = /<\/urlset>/i;
const URL_PATTERN = /<url\b[^>]*>[\s\S]*?<\/url>/gi;
const LOC_PATTERN = /<loc>([\s\S]*?)<\/loc>/i;
const GUIDE_URL_PREFIX = `${SITE_URL}/learn/`;

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function unescapeXml(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function readLoc(entry: string): string | null {
  const match = entry.match(LOC_PATTERN);
  return match ? unescapeXml(match[1].trim()) : null;
}

function guideEntry(post: SitemapPost): string {
  const loc = `${GUIDE_URL_PREFIX}${post.slug}`;
  const date = post.published_at?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  const lastmod = date ? `<lastmod>${date}</lastmod>` : "";
  return `<url><loc>${escapeXml(loc)}</loc>${lastmod}<changefreq>monthly</changefreq><priority>0.6</priority></url>`;
}

/** Replaces guide detail entries while preserving the other entries in the built sitemap. */
export function buildSitemapXml(template: string, posts: SitemapPost[]): string | null {
  if (!template?.trim() || !Array.isArray(posts) || posts.length === 0) return null;

  const open = template.match(URLSET_OPEN_PATTERN);
  const close = template.match(URLSET_CLOSE_PATTERN);
  if (!open || !close || open.index === undefined || close.index === undefined || open.index >= close.index) return null;

  const bodyStart = open.index + open[0].length;
  const existingBody = template.slice(bodyStart, close.index);
  const entries: string[] = [];
  const retainedLocs = new Set<string>();

  for (const match of existingBody.matchAll(URL_PATTERN)) {
    const entry = match[0].trim();
    const loc = readLoc(entry);
    if (loc?.startsWith(GUIDE_URL_PREFIX)) continue;
    if (loc) {
      if (retainedLocs.has(loc)) continue;
      retainedLocs.add(loc);
    }
    entries.push(entry);
  }

  const guideLocs = new Set<string>();
  for (const post of posts) {
    if (!post || typeof post.slug !== "string" || !post.slug) continue;
    const loc = `${GUIDE_URL_PREFIX}${post.slug}`;
    if (retainedLocs.has(loc) || guideLocs.has(loc)) continue;
    guideLocs.add(loc);
    entries.push(guideEntry(post));
  }

  if (entries.length === 0 || guideLocs.size === 0) return null;
  return `${template.slice(0, bodyStart)}\n  ${entries.join("\n  ")}\n${template.slice(close.index)}`;
}
