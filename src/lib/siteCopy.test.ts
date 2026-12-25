import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import * as contact from "./contact";
import * as content from "./siteContent";
import contactSource from "@/components/site/ContactSteve.tsx?raw";
import headerSource from "@/components/site/SiteHeader.tsx?raw";
import footerSource from "@/components/site/SiteFooter.tsx?raw";
import guidesSource from "@/components/site/GuidesIndex.tsx?raw";
import articleSource from "@/components/ArticleLayout.tsx?raw";
import contactLib from "./contact.ts?raw";
import contentLib from "./siteContent.ts?raw";
import prerenderLib from "./prerenderHtml.ts?raw";
import { renderArticleBody, renderGuidesIndexBody } from "./prerenderHtml";

// Vitest does not process CSS imports, so the stylesheet is read from disk.
const siteCss = readFileSync(resolve(process.cwd(), "src/components/site/site.css"), "utf8");
const EM_DASH = "\u2014";
const BANNED = /\bfree\b|no credit card/i;

describe("site copy rules", () => {
  it("has no em-dashes and never says free in the shared UI strings", () => {
    const strings = [...Object.values(contact), ...Object.values(content)]
      .flatMap((value) => (Array.isArray(value) ? value.map((item) => item.label) : [value]))
      .filter((value): value is string => typeof value === "string");
    expect(strings.length).toBeGreaterThan(10);
    for (const value of strings) {
      expect(value).not.toContain(EM_DASH);
      expect(value).not.toMatch(BANNED);
    }
  });
  it("has no em-dashes and never says free in the new component, style and helper files", () => {
    const sources = { contactSource, headerSource, footerSource, guidesSource, articleSource, siteCss, contactLib, contentLib, prerenderLib };
    for (const [name, source] of Object.entries(sources)) {
      expect(source.length, name).toBeGreaterThan(100);
      expect(source.includes(EM_DASH), `${name} has an em-dash`).toBe(false);
      expect(BANNED.test(source), `${name} says free`).toBe(false);
    }
  });
  it("keeps the rules in the prerendered pages", () => {
    const html =
      renderGuidesIndexBody([{ slug: "a", title: "A", description: "B" }]) +
      renderArticleBody({ title: "A", publishedAt: "2026-01-01T00:00:00Z", contentHtml: "<p>B</p>" });
    expect(html).not.toContain(EM_DASH);
    expect(html.replace(/<[^>]+>/g, " ")).not.toMatch(BANNED);
  });
});

describe("prepareArticleHtml", () => {
  it("drops the heading that opens the article and turns any other h1 into an h2", () => {
    expect(content.prepareArticleHtml('<h1 class="t">Title</h1><p>Text</p><h1>Later</h1>')).toBe("<p>Text</p><h2>Later</h2>");
    expect(content.prepareArticleHtml("<p>Text</p><h2>Part</h2>")).toBe("<p>Text</p><h2>Part</h2>");
  });
});

describe("formatGuideDate", () => {
  it("prints the UTC day and tolerates bad input", () => {
    expect(content.formatGuideDate("2025-12-16T02:00:00Z")).toBe("December 16, 2025");
    expect(content.formatGuideDate(null)).toBeNull();
    expect(content.formatGuideDate("not a date")).toBeNull();
  });
});
