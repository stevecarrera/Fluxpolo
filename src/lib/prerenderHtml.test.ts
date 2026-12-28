import { describe, expect, it } from "vitest";
import { renderArticleBody, renderGuidesIndexBody, renderPrerenderedHtml } from "./prerenderHtml";
import { CONTACT_EMAIL, CONTACT_MAILTO } from "./contact";
import { FOOTER_COPY, SITE_FONTS_HREF } from "./siteContent";

const TEMPLATE = `<!doctype html><html><head>
<title>Default title</title>
<meta name="description" content="Default description">
<meta property="og:type" content="website" />
<meta property="og:image" content="https://example.com/logo.png">
<meta property="og:title" content="Default title">
</head><body><div id="root"></div></body></html>`;

const page = {
  title: `Fouls "explained" <script>alert(1)</script> & more | FluxPolo`,
  description: `A "quoted" description with $1 and <b>tags</b>`,
  canonicalUrl: "https://fluxpolo.com/learn/water-polo-fouls-explained",
  ogType: "article" as const,
  jsonLd: { "@type": "Article", headline: "</script><script>alert(2)</script>" },
  bodyHtml: renderArticleBody({ title: "Fouls <explained>", publishedAt: "2025-12-16T08:00:00Z", contentHtml: "<p>Body text</p>" }),
};

describe("renderPrerenderedHtml", () => {
  const html = renderPrerenderedHtml(TEMPLATE, page)!;

  it("escapes the title and attributes", () => {
    expect(html).toContain("<title>Fouls &quot;explained&quot; &lt;script&gt;alert(1)&lt;/script&gt; &amp; more | FluxPolo</title>");
    expect(html).toContain('content="A &quot;quoted&quot; description with $1 and &lt;b&gt;tags&lt;/b&gt;"');
    expect(html).not.toContain("<script>alert");
  });
  it("sets the page's own canonical, social tags and structured data once each", () => {
    expect(html.match(/rel="canonical"/g)).toHaveLength(1);
    expect(html).toContain('<link rel="canonical" href="https://fluxpolo.com/learn/water-polo-fouls-explained" />');
    expect(html).toContain('<meta property="og:url" content="https://fluxpolo.com/learn/water-polo-fouls-explained" />');
    expect(html).toContain('<meta property="og:type" content="article" />');
    expect(html.match(/property="og:title"/g)).toHaveLength(1);
    expect(html).toContain('<meta property="og:image" content="https://example.com/logo.png">');
    expect(html).toContain('<script type="application/ld+json" data-fp-seo>');
  });
  it("keeps the original head values for the app to restore", () => {
    const stored = html.match(/<script type="application\/json" id="fp-head-defaults">(.*?)<\/script>/)![1];
    expect(JSON.parse(stored)).toMatchObject({ title: "Default title", canonical: null, ogUrl: null, ogType: "website" });
  });
  it("puts the article heading and text inside the root element", () => {
    expect(html).toMatch(/<div id="root">.*<h1[^>]*>Fouls &lt;explained&gt;<\/h1>.*<p>Body text<\/p>.*<\/div><\/body>/s);
    expect(html).toContain("December 16, 2025");
  });
  it("loads the site fonts in the head so the page is styled before JavaScript runs", () => {
    expect(html.match(/data-fp-site-fonts/g)).toHaveLength(1);
    expect(html).toContain(`href="${SITE_FONTS_HREF.replace(/&/g, "&amp;")}"`);
    expect(html.indexOf("data-fp-site-fonts")).toBeLessThan(html.indexOf("</head>"));
  });
  it("returns null when the template is not the built index.html", () => {
    expect(renderPrerenderedHtml("<html><head><title>x</title></head><body></body></html>", page)).toBeNull();
  });
});

const parse = (html: string) => {
  const host = document.createElement("div");
  host.innerHTML = html;
  return host;
};

const expectShell = (dom: HTMLElement, kind: string) => {
  expect(dom.querySelector(".fp-site")).toHaveAttribute("data-fp-prerendered", kind);
  const navLinks = Array.from(dom.querySelectorAll("header.site-nav nav a"));
  expect(navLinks.map((a) => a.textContent?.trim())).toEqual(["Features", "For Programs", "Guides", "Contact Steve", "Launch App \u2192"]);
  expect(navLinks.map((a) => a.getAttribute("href"))).toEqual(["/#features", "/#program", "/learn", CONTACT_MAILTO, "/app"]);
  expect(dom.querySelector("header.site-nav a.logo-link")).toHaveAttribute("href", "/");
  const footer = dom.querySelector("footer.fp-foot")!;
  expect(footer).toHaveTextContent(FOOTER_COPY);
  expect(Array.from(footer.querySelectorAll(".foot-links a")).map((a) => a.getAttribute("href"))).toEqual([
    "/privacy", "/terms", "/learn", "/printable-water-polo-stats-sheet", CONTACT_MAILTO,
  ]);
  expect(dom.querySelectorAll("h1")).toHaveLength(1);
  // Every contact link in the static HTML is a real mailto link to the one shared address.
  const mailto = Array.from(dom.querySelectorAll('a[href^="mailto:"]'));
  expect(mailto.length).toBeGreaterThanOrEqual(2);
  for (const link of mailto) expect(link.getAttribute("href")).toBe(`mailto:${CONTACT_EMAIL}`);
};

describe("renderGuidesIndexBody", () => {
  const posts = [
    { slug: "water-polo-fouls-explained", title: "Fouls <explained>", description: "Ordinary & exclusion fouls." },
    { slug: "six-on-five", title: "Six on Five", description: null },
  ];
  const dom = parse(renderGuidesIndexBody(posts, { logoSrc: "/assets/flux-logo-black-abc123.png" }));

  it("uses the shared header and footer with the built logo", () => {
    expectShell(dom, "guides");
    expect(dom.querySelector("header.site-nav img.logo")).toHaveAttribute("src", "/assets/flux-logo-black-abc123.png");
    expect(dom.querySelector("header.site-nav img.logo")).toHaveAttribute("alt", "FLUX");
  });
  it("renders the heading block and a numbered card per guide", () => {
    expect(dom.querySelector(".page-head h1")).toHaveTextContent("Water Polo Coaching Guides");
    expect(dom.querySelector(".page-head .k")).toHaveTextContent(/01\s+\/\s+Coaching Guides/);
    const cards = Array.from(dom.querySelectorAll(".guide-grid .guide-card"));
    expect(cards).toHaveLength(2);
    expect(cards[0].querySelector("a")).toHaveAttribute("href", "/learn/water-polo-fouls-explained");
    expect(cards[0].querySelector(".num b")).toHaveTextContent("01");
    expect(cards[0].querySelector("h2")).toHaveTextContent("Fouls <explained>");
    expect(cards[0].querySelector("p")).toHaveTextContent("Ordinary & exclusion fouls.");
    expect(cards[0].querySelector(".more")).toHaveTextContent("Read guide");
    expect(cards[1].querySelector("p")).toBeNull();
  });
  it("falls back to the word FLUX when the built logo is not found", () => {
    const fallback = parse(renderGuidesIndexBody(posts));
    expect(fallback.querySelector("header.site-nav .logo")).toHaveTextContent("FLUX");
    expect(fallback.querySelector("img")).toBeNull();
  });
});

describe("renderArticleBody", () => {
  const dom = parse(
    renderArticleBody({
      title: "Fouls <explained>",
      publishedAt: "2025-12-16T08:00:00Z",
      contentHtml: "<h1>Fouls</h1><h2>Ordinary fouls</h2><p>Body text</p>",
    }),
  );

  it("uses the shared header and footer and keeps a single h1", () => {
    expectShell(dom, "article");
    expect(dom.querySelector("article.article h1")).toHaveTextContent("Fouls <explained>");
    expect(dom.querySelector(".article-body h2")).toHaveTextContent("Ordinary fouls");
  });
  it("renders the back link, the byline and the article text", () => {
    expect(dom.querySelector("a.crumb")).toHaveAttribute("href", "/learn");
    expect(dom.querySelector("a.crumb")).toHaveTextContent("All Coaching Guides");
    expect(dom.querySelector(".byline time")).toHaveAttribute("datetime", "2025-12-16T08:00:00Z");
    expect(dom.querySelector(".byline")).toHaveTextContent("December 16, 2025");
    expect(dom.querySelector(".byline")).toHaveTextContent("by Steve Carrera");
    expect(dom.querySelector(".article-body")).toHaveTextContent("Body text");
  });
  it("ends with the call to action: Get Started and a Contact Steve mailto link", () => {
    const cta = dom.querySelector(".cta-band")!;
    expect(cta.querySelector("a.btn.primary")).toHaveAttribute("href", "/app/auth");
    expect(cta.querySelector("a.btn.primary")).toHaveTextContent("Get Started");
    expect(cta.querySelector("a.btn.secondary")).toHaveAttribute("href", CONTACT_MAILTO);
    expect(cta.querySelector("a.btn.secondary")).toHaveTextContent("Contact Steve");
    expect(cta.textContent).not.toMatch(/free|pricing|credit card/i);
  });
});
