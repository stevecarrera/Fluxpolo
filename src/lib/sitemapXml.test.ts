import { describe, expect, it } from "vitest";
import { buildSitemapXml } from "./sitemapXml";

const TEMPLATE = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://fluxpolo.com/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>
  <url><loc>https://fluxpolo.com/learn</loc><changefreq>weekly</changefreq><priority>0.7</priority></url>
  <url><loc>https://fluxpolo.com/privacy</loc><changefreq>monthly</changefreq><priority>0.3</priority></url>
  <url><loc>https://fluxpolo.com/learn/stale-guide</loc><lastmod>2025-01-01</lastmod><changefreq>monthly</changefreq><priority>0.6</priority></url>
</urlset>`;

const locs = (xml: string) => Array.from(xml.matchAll(/<loc>([\s\S]*?)<\/loc>/g)).map((match) => match[1]);

describe("buildSitemapXml", () => {
  it("keeps static entries and the guides index", () => {
    const xml = buildSitemapXml(TEMPLATE, [{ slug: "fresh-guide", published_at: "2026-12-21T12:00:00Z" }])!;
    expect(locs(xml)).toEqual([
      "https://fluxpolo.com/",
      "https://fluxpolo.com/learn",
      "https://fluxpolo.com/privacy",
      "https://fluxpolo.com/learn/fresh-guide",
    ]);
    expect(xml).toContain("<changefreq>weekly</changefreq><priority>0.7</priority>");
  });

  it("replaces stale guide entries and adds new slugs with published dates", () => {
    const xml = buildSitemapXml(TEMPLATE, [
      { slug: "fresh-guide", published_at: "2026-12-21T12:00:00Z" },
      { slug: "undated-guide", published_at: null },
    ])!;
    expect(xml).not.toContain("stale-guide");
    expect(xml).toContain(
      "<url><loc>https://fluxpolo.com/learn/fresh-guide</loc><lastmod>2026-12-21</lastmod><changefreq>monthly</changefreq><priority>0.6</priority></url>",
    );
    expect(xml).toContain(
      "<url><loc>https://fluxpolo.com/learn/undated-guide</loc><changefreq>monthly</changefreq><priority>0.6</priority></url>",
    );
  });

  it("escapes XML in generated URLs", () => {
    const xml = buildSitemapXml(TEMPLATE, [{ slug: `shots-&-<goals>-\"coach's\"`, published_at: null }])!;
    expect(xml).toContain(
      "https://fluxpolo.com/learn/shots-&amp;-&lt;goals&gt;-&quot;coach&apos;s&quot;",
    );
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    expect(doc.getElementsByTagName("parsererror")).toHaveLength(0);
  });

  it("does not duplicate static or guide URLs", () => {
    const duplicatedTemplate = TEMPLATE.replace(
      "</urlset>",
      "  <url><loc>https://fluxpolo.com/privacy</loc><changefreq>monthly</changefreq><priority>0.3</priority></url>\n</urlset>",
    );
    const xml = buildSitemapXml(duplicatedTemplate, [
      { slug: "fresh-guide", published_at: null },
      { slug: "fresh-guide", published_at: "2026-12-21T12:00:00Z" },
    ])!;
    const urls = locs(xml);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("returns null instead of replacing a sitemap when inputs are missing", () => {
    expect(buildSitemapXml("", [{ slug: "fresh-guide", published_at: null }])).toBeNull();
    expect(buildSitemapXml(TEMPLATE, [])).toBeNull();
    expect(buildSitemapXml("<html></html>", [{ slug: "fresh-guide", published_at: null }])).toBeNull();
  });
});
