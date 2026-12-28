// Pure helpers for canonical URLs, descriptions and schema.org JSON-LD.
// No React, no browser APIs, no path aliases: the build-time prerender imports this file too.

export const SITE_URL = "https://fluxpolo.com";
export const SITE_NAME = "FluxPolo";
export const AUTHOR_NAME = "Steve Carrera";
export const PUBLISHER_LOGO_URL = `${SITE_URL}/icon-512.png`;
export const GUIDES_NAME = "Coaching Guides";
export const GUIDES_TITLE = "Water Polo Coaching Guides";
export const GUIDES_DESCRIPTION =
  "Learn water polo coaching strategies, stat tracking tips, and game analysis techniques. Resources for coaches at all levels.";
export const EXCERPT_MAX_LENGTH = 160;

type JsonLdNode = Record<string, unknown>;

export interface BreadcrumbItem {
  name: string;
  path: string;
}

export interface ArticleInput {
  title: string;
  description?: string | null;
  slug: string;
  publishedAt?: string | null;
  contentHtml?: string | null;
}

export interface CollectionPageInput {
  name: string;
  description: string;
  path: string;
  posts?: { slug: string; title: string }[];
}

/** Replaces em-dashes with a comma and collapses whitespace. */
export function cleanText(value: string): string {
  return value
    .replace(/\s*\u2014\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Absolute canonical URL for a site path: no query, no hash, no trailing slash (except the homepage). */
export function buildCanonicalUrl(path: string = "/"): string {
  let clean = (path || "/").trim();
  if (clean.startsWith(SITE_URL)) clean = clean.slice(SITE_URL.length);
  clean = clean.split("#")[0].split("?")[0];
  if (!clean.startsWith("/")) clean = `/${clean}`;
  clean = clean.replace(/\/{2,}/g, "/");
  if (clean.length > 1) clean = clean.replace(/\/+$/, "");
  return clean === "/" || clean === "" ? `${SITE_URL}/` : `${SITE_URL}${clean}`;
}

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

/** Plain text of an HTML fragment. */
export function stripHtml(html: string): string {
  const text = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (entity) => ENTITIES[entity] ?? entity);
  return cleanText(text);
}

/** Short plain-text excerpt of an HTML fragment, cut at a word boundary. */
export function buildExcerpt(html: string, maxLength: number = EXCERPT_MAX_LENGTH): string {
  const text = stripHtml(html);
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength - 3);
  const lastSpace = cut.lastIndexOf(" ");
  const trimmed = (lastSpace > maxLength / 2 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:.]+$/, "");
  return `${trimmed}...`;
}

/** The post description, or a trimmed excerpt of the content when there is none. */
export function resolveDescription(description: string | null | undefined, contentHtml: string | null | undefined): string {
  const own = description ? cleanText(description) : "";
  if (own) return own;
  return contentHtml ? buildExcerpt(contentHtml) : "";
}

function toIsoDate(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function buildArticleJsonLd({ title, description, slug, publishedAt, contentHtml }: ArticleInput): JsonLdNode {
  const url = buildCanonicalUrl(`/learn/${slug}`);
  const published = toIsoDate(publishedAt);
  const resolved = resolveDescription(description, contentHtml);
  const node: JsonLdNode = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: cleanText(title),
    url,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    author: { "@type": "Person", name: AUTHOR_NAME },
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      logo: { "@type": "ImageObject", url: PUBLISHER_LOGO_URL },
    },
  };
  if (resolved) node.description = resolved;
  if (published) {
    node.datePublished = published;
    node.dateModified = published;
  }
  return node;
}

export function buildBreadcrumbJsonLd(items: BreadcrumbItem[]): JsonLdNode {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: cleanText(item.name),
      item: buildCanonicalUrl(item.path),
    })),
  };
}

/** Home > Coaching Guides */
export function guidesBreadcrumbItems(): BreadcrumbItem[] {
  return [
    { name: "Home", path: "/" },
    { name: GUIDES_NAME, path: "/learn" },
  ];
}

/** Home > Coaching Guides > article title */
export function articleBreadcrumbItems(title: string, slug: string): BreadcrumbItem[] {
  return [...guidesBreadcrumbItems(), { name: title, path: `/learn/${slug}` }];
}

export function buildCollectionPageJsonLd({ name, description, path, posts = [] }: CollectionPageInput): JsonLdNode {
  const url = buildCanonicalUrl(path);
  const node: JsonLdNode = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: cleanText(name),
    description: cleanText(description),
    url,
    isPartOf: { "@type": "WebSite", name: SITE_NAME, url: `${SITE_URL}/` },
  };
  if (posts.length > 0) {
    node.mainEntity = {
      "@type": "ItemList",
      itemListElement: posts.map((post, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: cleanText(post.title),
        url: buildCanonicalUrl(`/learn/${post.slug}`),
      })),
    };
  }
  return node;
}

/** A plain page of the site, such as a download page. */
export function buildWebPageJsonLd({ name, description, path }: { name: string; description: string; path: string }): JsonLdNode {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: cleanText(name),
    description: cleanText(description),
    url: buildCanonicalUrl(path),
    isPartOf: { "@type": "WebSite", name: SITE_NAME, url: `${SITE_URL}/` },
  };
}

/** Combines several nodes into one JSON-LD document with a single @context. */
export function buildJsonLdGraph(nodes: JsonLdNode[]): JsonLdNode {
  return {
    "@context": "https://schema.org",
    "@graph": nodes.map((node) => {
      const { "@context": _context, ...rest } = node;
      return rest;
    }),
  };
}

/** JSON text that is safe to place inside a script tag. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}
