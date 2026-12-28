// Build-only Vite plugin: writes static HTML for /learn and each published guide,
// so the title, description, social tags, JSON-LD and article text are in the HTML before JavaScript runs.
// It fails safe: any error, timeout or empty result skips prerendering and the build still succeeds.
// Build refresh marker: 2026-12-28 (forces a fresh production build to prerender newly published guides).

import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadEnv, type Plugin } from "vite";
import { renderArticleBody, renderGuidesIndexBody, renderPrerenderedHtml, renderStatsSheetBody } from "../src/lib/prerenderHtml";
import {
  STATS_SHEET_DESCRIPTION,
  STATS_SHEET_H1,
  STATS_SHEET_PATH,
  STATS_SHEET_TITLE,
  statsSheetBreadcrumbItems,
} from "../src/lib/statsSheetContent";
import { SANITIZE_CONFIG } from "../src/lib/sanitizeConfig";
import { buildSitemapXml } from "../src/lib/sitemapXml";
import {
  GUIDES_DESCRIPTION,
  GUIDES_TITLE,
  SITE_NAME,
  articleBreadcrumbItems,
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  buildCollectionPageJsonLd,
  buildJsonLdGraph,
  buildWebPageJsonLd,
  guidesBreadcrumbItems,
  resolveDescription,
} from "../src/lib/seoSchema";

const FETCH_TIMEOUT_MS = 5000;
// Published builds are rejected above 50,000 files, so the number of generated pages is capped.
const MAX_PRERENDER_PAGES = Number(process.env.PRERENDER_MAX_PAGES) || 500;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

interface PostRow {
  slug: string;
  title: string;
  description: string | null;
  content_html: string;
  published_at: string | null;
}

async function fetchPublishedPosts(supabaseUrl: string, anonKey: string): Promise<PostRow[]> {
  const query =
    "select=slug,title,description,content_html,published_at&status=eq.published" +
    `&order=published_at.desc,slug.asc&limit=${MAX_PRERENDER_PAGES}`;
  const response = await fetch(`${supabaseUrl.replace(/\/+$/, "")}/rest/v1/seo_posts?${query}`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`posts request returned ${response.status}`);
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) throw new Error("posts response was not a list");
  return rows.filter(
    (row): row is PostRow =>
      !!row &&
      typeof row.slug === "string" &&
      SLUG_PATTERN.test(row.slug) &&
      typeof row.title === "string" &&
      typeof row.content_html === "string",
  );
}

async function createSanitizer(): Promise<(html: string) => string> {
  // Loaded by name at run time so a missing package only skips prerendering.
  const jsdomName = "jsdom";
  const purifyName = "dompurify";
  const jsdom = await import(jsdomName);
  const purifyModule = await import(purifyName);
  const createDOMPurify = purifyModule.default ?? purifyModule;
  const purify = createDOMPurify(new jsdom.JSDOM("").window);
  if (!purify.isSupported) throw new Error("HTML sanitizer is not available");
  return (html: string) => String(purify.sanitize(html, SANITIZE_CONFIG));
}

// The hashed URL of the black FLUX logo in the build, so the static header shows the same image the app does.
// A missing logo is not an error: the header falls back to the word FLUX until the app loads.
async function findLogoSrc(outDir: string): Promise<string | null> {
  try {
    const files = await readdir(path.join(outDir, "assets"));
    const logo = files.find((file) => /^flux-logo-black[-.].*\.png$/.test(file) || file === "flux-logo-black.png");
    return logo ? `/assets/${logo}` : null;
  } catch {
    return null;
  }
}

// The printable stats sheet page has fixed content, so it needs no backend and is written on its own:
// it still appears when the guides cannot be fetched, and a failure here never stops the guides.
async function prerenderStatsSheet(outDir: string): Promise<void> {
  const template = await readFile(path.join(outDir, "index.html"), "utf8");
  const html = renderPrerenderedHtml(template, {
    title: STATS_SHEET_TITLE,
    description: STATS_SHEET_DESCRIPTION,
    canonicalUrl: buildCanonicalUrl(STATS_SHEET_PATH),
    ogType: "website",
    jsonLd: buildJsonLdGraph([
      buildWebPageJsonLd({ name: STATS_SHEET_H1, description: STATS_SHEET_DESCRIPTION, path: STATS_SHEET_PATH }),
      buildBreadcrumbJsonLd(statsSheetBreadcrumbItems()),
    ]),
    bodyHtml: renderStatsSheetBody({ logoSrc: await findLogoSrc(outDir) }),
  });
  if (!html) throw new Error("built index.html has an unexpected shape");
  const route = STATS_SHEET_PATH.replace(/^\/+/, "");
  await mkdir(path.join(outDir, route), { recursive: true });
  await writeFile(path.join(outDir, `${route}.html`), html, "utf8");
  await writeFile(path.join(outDir, route, "index.html"), html, "utf8");
  console.log("[prerender-learn] wrote the printable stats sheet page");
}

async function prerender(outDir: string, supabaseUrl: string | undefined, anonKey: string | undefined): Promise<void> {
  if (!supabaseUrl || !anonKey) throw new Error("backend address or public key is not set");
  const template = await readFile(path.join(outDir, "index.html"), "utf8");
  let posts: PostRow[];
  let source = "VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY";
  try {
    posts = await fetchPublishedPosts(supabaseUrl, anonKey);
    if (posts.length === 0) throw new Error("no published guides were returned");
  } catch (primaryError) {
    const fallbackUrl = process.env.SUPABASE_URL;
    const fallbackKey = process.env.SUPABASE_PUBLISHABLE_KEY;
    if (!fallbackUrl || !fallbackKey) throw primaryError;
    console.warn("[prerender-learn] VITE_ fetch failed or returned no guides, retrying once with SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY");
    posts = await fetchPublishedPosts(fallbackUrl, fallbackKey);
    if (posts.length === 0) throw new Error("no published guides were returned by the fallback");
    source = "SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY";
  }
  console.log(`[prerender-learn] using ${source}`);
  const sanitize = await createSanitizer();
  const shell = { logoSrc: await findLogoSrc(outDir) };

  const pages: { file: string; html: string }[] = [];
  const add = (routePath: string, html: string | null) => {
    if (!html) throw new Error("built index.html has an unexpected shape");
    // Both file layouts are written so the page is served without a redirect whichever one the host prefers.
    pages.push({ file: `${routePath}.html`, html }, { file: path.join(routePath, "index.html"), html });
  };

  add(
    "learn",
    renderPrerenderedHtml(template, {
      title: `${GUIDES_TITLE} | ${SITE_NAME}`,
      description: GUIDES_DESCRIPTION,
      canonicalUrl: buildCanonicalUrl("/learn"),
      ogType: "website",
      jsonLd: buildJsonLdGraph([
        buildCollectionPageJsonLd({ name: GUIDES_TITLE, description: GUIDES_DESCRIPTION, path: "/learn", posts }),
        buildBreadcrumbJsonLd(guidesBreadcrumbItems()),
      ]),
      bodyHtml: renderGuidesIndexBody(posts, shell),
    }),
  );

  for (const post of posts) {
    add(
      path.join("learn", post.slug),
      renderPrerenderedHtml(template, {
        title: `${post.title} | ${SITE_NAME}`,
        description: resolveDescription(post.description, post.content_html),
        canonicalUrl: buildCanonicalUrl(`/learn/${post.slug}`),
        ogType: "article",
        jsonLd: buildJsonLdGraph([
          buildArticleJsonLd({
            title: post.title,
            description: post.description,
            slug: post.slug,
            publishedAt: post.published_at,
            contentHtml: post.content_html,
          }),
          buildBreadcrumbJsonLd(articleBreadcrumbItems(post.title, post.slug)),
        ]),
        bodyHtml: renderArticleBody({
          title: post.title,
          publishedAt: post.published_at,
          contentHtml: sanitize(post.content_html),
        }, shell),
      }),
    );
  }

  const sitemapTemplate = await readFile(path.join(outDir, "sitemap.xml"), "utf8");
  const sitemap = buildSitemapXml(sitemapTemplate, posts);
  if (!sitemap) throw new Error("sitemap template or published guides are missing");
  const sitemapUrlCount = sitemap.match(/<url\b/g)?.length ?? 0;
  if (sitemapUrlCount === 0) throw new Error("generated sitemap has no URLs");

  // Nothing is written until every page and the sitemap rendered, so a failure never leaves a partial set behind.
  for (const page of pages) {
    const target = path.join(outDir, page.file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, page.html, "utf8");
  }
  await writeFile(path.join(outDir, "sitemap.xml"), sitemap, "utf8");
  console.log(`[prerender-learn] wrote ${posts.length} guide pages and the guides list`);
  console.log(`[prerender-learn] wrote ${sitemapUrlCount} sitemap URLs`);
}

export function prerenderLearn(): Plugin {
  let outDir = "";
  let env: Record<string, string> = {};
  return {
    name: "fp-prerender-learn",
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
      env = loadEnv(config.mode, config.root, "VITE_");
    },
    async closeBundle() {
      try {
        await prerenderStatsSheet(outDir);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        console.warn(`[prerender-learn] skipped the printable stats sheet page, the build continues: ${reason}`);
      }
      try {
        await prerender(outDir, env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        console.warn(`[prerender-learn] skipped, the build continues without prerendered guides: ${reason}`);
      }
    },
  };
}
