import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(path.resolve(process.cwd(), file), "utf8");
const sitemap = read("public/sitemap.xml");
const robots = read("public/robots.txt");
const indexHtml = read("index.html");

const doc = new DOMParser().parseFromString(sitemap, "application/xml");
const locs = Array.from(doc.getElementsByTagName("loc")).map((el) => el.textContent ?? "");

describe("public/sitemap.xml", () => {
  it("is a valid urlset", () => {
    expect(doc.getElementsByTagName("parsererror")).toHaveLength(0);
    expect(doc.documentElement.tagName).toBe("urlset");
    expect(doc.documentElement.namespaceURI).toBe("http://www.sitemaps.org/schemas/sitemap/0.9");
    expect(doc.getElementsByTagName("url")).toHaveLength(locs.length);
  });
  it("only lists fluxpolo.com pages, each once", () => {
    expect(locs.length).toBeGreaterThan(0);
    for (const loc of locs) expect(loc.startsWith("https://fluxpolo.com")).toBe(true);
    expect(new Set(locs).size).toBe(locs.length);
  });
  it("includes the homepage, the guides page and 31 guides", () => {
    expect(locs).toContain("https://fluxpolo.com/");
    expect(locs).toContain("https://fluxpolo.com/learn");
    expect(locs).toContain("https://fluxpolo.com/printable-water-polo-stats-sheet");
    const posts = locs.filter((loc) => /^https:\/\/fluxpolo\.com\/learn\/[a-z0-9-]+$/.test(loc));
    expect(posts).toHaveLength(31);
  });
  it("excludes the app and every nested app route", () => {
    for (const loc of locs) {
      const pathname = new URL(loc).pathname;
      expect(pathname === "/app" || pathname.startsWith("/app/")).toBe(false);
    }
  });
  it("gives each dated entry a real calendar date", () => {
    for (const el of Array.from(doc.getElementsByTagName("lastmod"))) {
      expect(el.textContent).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});

describe("public/robots.txt", () => {
  it("references the site sitemap", () => {
    const lines = robots.split("\n").map((line) => line.trim());
    expect(lines).toContain("Sitemap: https://fluxpolo.com/sitemap.xml");
  });
  it("does not block the public pages", () => {
    expect(robots).not.toMatch(/^Disallow: \/$/m);
    expect(robots).not.toMatch(/^Disallow: \/learn/m);
  });
});

describe("index.html", () => {
  it("does not give non-prerendered routes a homepage canonical or og:url", () => {
    expect(indexHtml).not.toContain('<link rel="canonical" href="https://fluxpolo.com/" />');
    expect(indexHtml).not.toContain('<meta property="og:url" content="https://fluxpolo.com/" />');
    expect(indexHtml.match(/rel="canonical"/g)).toBeNull();
  });
  it("uses the requested homepage title and description in every metadata tag", () => {
    const title = "FluxPolo: the fastest way to capture, analyze, and share water polo stats";
    const description = "FluxPolo is the fastest way to capture, analyze, and share water polo stats on any device, built by a coach for coaches.";
    expect(indexHtml).toContain(`<title>${title}</title>`);
    expect(indexHtml).toContain(`<meta name="description" content="${description}">`);
    expect(indexHtml).toContain(`<meta property="og:title" content="${title}">`);
    expect(indexHtml).toContain(`<meta property="og:description" content="${description}">`);
    expect(indexHtml).toContain(`<meta name="twitter:title" content="${title}">`);
    expect(indexHtml).toContain(`<meta name="twitter:description" content="${description}">`);
  });
});
