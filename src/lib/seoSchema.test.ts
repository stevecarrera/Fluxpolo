import { describe, expect, it } from "vitest";
import {
  articleBreadcrumbItems,
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  buildCollectionPageJsonLd,
  buildExcerpt,
  buildJsonLdGraph,
  resolveDescription,
  serializeJsonLd,
} from "./seoSchema";

const EM_DASH = "\u2014";

describe("buildCanonicalUrl", () => {
  it("keeps the trailing slash only on the homepage", () => {
    expect(buildCanonicalUrl("/")).toBe("https://fluxpolo.com/");
    expect(buildCanonicalUrl("")).toBe("https://fluxpolo.com/");
    expect(buildCanonicalUrl("/learn/")).toBe("https://fluxpolo.com/learn");
  });
  it("drops the query and hash and adds a missing leading slash", () => {
    expect(buildCanonicalUrl("/?ref=x#features")).toBe("https://fluxpolo.com/");
    expect(buildCanonicalUrl("learn/water-polo-fouls-explained?utm=1")).toBe(
      "https://fluxpolo.com/learn/water-polo-fouls-explained",
    );
  });
});

describe("buildArticleJsonLd", () => {
  const article = buildArticleJsonLd({
    title: "Water Polo Fouls Explained",
    description: "A plain guide to fouls.",
    slug: "water-polo-fouls-explained",
    publishedAt: "2025-12-16T08:00:00Z",
  });

  it("describes the post as a schema.org Article", () => {
    expect(article["@context"]).toBe("https://schema.org");
    expect(article["@type"]).toBe("Article");
    expect(article.headline).toBe("Water Polo Fouls Explained");
    expect(article.description).toBe("A plain guide to fouls.");
    expect(article.datePublished).toBe("2025-12-16T08:00:00.000Z");
    expect(article.dateModified).toBe("2025-12-16T08:00:00.000Z");
    expect(article.mainEntityOfPage).toEqual({
      "@type": "WebPage",
      "@id": "https://fluxpolo.com/learn/water-polo-fouls-explained",
    });
  });
  it("names Steve Carrera as author and FluxPolo as publisher with a logo", () => {
    expect(article.author).toEqual({ "@type": "Person", name: "Steve Carrera" });
    expect(article.publisher).toMatchObject({
      "@type": "Organization",
      name: "FluxPolo",
      logo: { "@type": "ImageObject", url: "https://fluxpolo.com/icon-512.png" },
    });
  });
  it("leaves the dates out when the post has no published date", () => {
    const undated = buildArticleJsonLd({ title: "T", slug: "t", publishedAt: null });
    expect(undated).not.toHaveProperty("datePublished");
    expect(undated).not.toHaveProperty("dateModified");
  });
  it("falls back to an excerpt of the content when there is no description", () => {
    const fallback = buildArticleJsonLd({
      title: "T",
      description: null,
      slug: "t",
      contentHtml: "<h2>Why it matters</h2><p>Shot efficiency tells you who should shoot.</p>",
    });
    expect(fallback.description).toBe("Why it matters Shot efficiency tells you who should shoot.");
  });
});

describe("description fallback", () => {
  it("uses the post description when there is one", () => {
    expect(resolveDescription("  Own description. ", "<p>Body</p>")).toBe("Own description.");
  });
  it("trims a long excerpt at a word boundary", () => {
    const html = `<p>${"Counterattack drills build speed &amp; decisions. ".repeat(12)}</p><script>alert(1)</script>`;
    const excerpt = resolveDescription(null, html);
    expect(excerpt.length).toBeLessThanOrEqual(160);
    expect(excerpt.endsWith("...")).toBe(true);
    expect(excerpt).toContain("speed & decisions");
    expect(excerpt).not.toMatch(/[<>]|alert/);
    expect(excerpt).not.toMatch(/\s\.\.\.$/);
  });
  it("is empty when there is nothing to describe", () => {
    expect(resolveDescription(null, null)).toBe("");
    expect(buildExcerpt("")).toBe("");
  });
});

describe("buildBreadcrumbJsonLd", () => {
  it("lists Home, Coaching Guides and the article in order", () => {
    const crumbs = buildBreadcrumbJsonLd(articleBreadcrumbItems("Water Polo Fouls Explained", "water-polo-fouls-explained"));
    expect(crumbs["@type"]).toBe("BreadcrumbList");
    expect(crumbs.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: "https://fluxpolo.com/" },
      { "@type": "ListItem", position: 2, name: "Coaching Guides", item: "https://fluxpolo.com/learn" },
      {
        "@type": "ListItem",
        position: 3,
        name: "Water Polo Fouls Explained",
        item: "https://fluxpolo.com/learn/water-polo-fouls-explained",
      },
    ]);
  });
});

describe("output text", () => {
  it("contains no em-dashes, even when the post text does", () => {
    const graph = buildJsonLdGraph([
      buildArticleJsonLd({
        title: `6 on 5 ${EM_DASH} the basics`,
        description: null,
        slug: "what-is-6-on-5-in-water-polo",
        publishedAt: "2025-12-13",
        contentHtml: `<p>The extra player${EM_DASH}the one left open${EM_DASH}shoots.</p>`,
      }),
      buildBreadcrumbJsonLd(articleBreadcrumbItems(`6 on 5 ${EM_DASH} the basics`, "what-is-6-on-5-in-water-polo")),
      buildCollectionPageJsonLd({
        name: `Guides ${EM_DASH} all`,
        description: `Tips ${EM_DASH} and more`,
        path: "/learn",
        posts: [{ slug: "a", title: `A ${EM_DASH} B` }],
      }),
    ]);
    const text = serializeJsonLd(graph);
    expect(text).not.toContain(EM_DASH);
    expect(text).toContain("6 on 5, the basics");
  });
  it("puts one @context on a graph and cannot close a script tag", () => {
    const graph = buildJsonLdGraph([buildBreadcrumbJsonLd([{ name: "</script><b>", path: "/" }])]);
    expect(graph["@context"]).toBe("https://schema.org");
    expect((graph["@graph"] as Record<string, unknown>[])[0]).not.toHaveProperty("@context");
    expect(serializeJsonLd(graph)).not.toContain("<");
  });
});
