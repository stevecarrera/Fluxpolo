import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import fluxLogoBlack from "@/assets/flux-logo-black.png";
import { ArticleContent, ArticleLayout } from "@/components/ArticleLayout";
import { GuidesIndex } from "./GuidesIndex";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";
import { renderArticleBody, renderGuidesIndexBody, renderSiteHeader } from "@/lib/prerenderHtml";

// The prerendered HTML is written by hand next to the React components. These tests fail
// when the two stop producing the same elements, classes, links and text.
const signature = (html: string) => {
  const host = document.createElement("div");
  host.innerHTML = html;
  const root = host.querySelector(".fp-site")!;
  const elements = Array.from(root.querySelectorAll("*")).map((el) =>
    [el.tagName, el.getAttribute("class") ?? "", el.getAttribute("href") ?? "", el.getAttribute("src") ?? "", el.getAttribute("datetime") ?? ""].join("|"),
  );
  return { elements, text: root.textContent };
};

const posts = [
  { slug: "how-to-track-stats", title: "How to Track <Water Polo> Stats", description: "Log each event & keep going." },
  { slug: "six-on-five", title: "Six on Five Basics", description: null },
];
const options = { logoSrc: fluxLogoBlack };

describe("prerendered guides pages match the React components", () => {
  it("guides list", () => {
    const react = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/learn"]}>
        <div className="fp-site">
          <SiteHeader />
          <GuidesIndex posts={posts} />
          <SiteFooter showContact />
        </div>
      </MemoryRouter>,
    );
    expect(signature(renderGuidesIndexBody(posts, options))).toEqual(signature(react));
  });
  it("empty guides list", () => {
    const react = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/learn"]}>
        <div className="fp-site">
          <SiteHeader />
          <GuidesIndex posts={[]} />
          <SiteFooter showContact />
        </div>
      </MemoryRouter>,
    );
    expect(signature(renderGuidesIndexBody([], options))).toEqual(signature(react));
  });
  it("guide article", () => {
    const post = {
      title: "Fouls \"explained\"",
      publishedAt: "2025-12-16T02:00:00Z",
      contentHtml: "<h1>Fouls</h1><h2>Ordinary fouls</h2><p>Body <a href=\"/learn\">text</a></p><ul><li>One</li></ul>",
    };
    const react = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/learn"]}>
        <ArticleLayout>
          <ArticleContent title={post.title} publishedAt={post.publishedAt} contentHtml={post.contentHtml} />
        </ArticleLayout>
      </MemoryRouter>,
    );
    expect(signature(renderArticleBody(post, options))).toEqual(signature(react));
  });

  // React prints void elements as "<img/>" and the prerender as "<img />"; nothing else may differ.
  const normalize = (html: string) => html.replace(/\s*\/>/g, "/>");
  const reactHeader = (path: string) =>
    renderToStaticMarkup(
      <MemoryRouter initialEntries={[path]}>
        <SiteHeader />
      </MemoryRouter>,
    );
  const navItems = (html: string) => {
    const host = document.createElement("div");
    host.innerHTML = html;
    return Array.from(host.querySelectorAll("header.site-nav nav a")).map((a) => [a.getAttribute("class"), a.textContent]);
  };

  it.each(["/learn", "/learn/how-to-track-stats"])("top nav on %s is the same HTML as the prerendered one", (path) => {
    expect(normalize(reactHeader(path))).toBe(normalize(renderSiteHeader(options)));
  });
  it("top nav has the same items in the same order on the homepage, the guides list and an article", () => {
    const expected = [
      [null, "Features"],
      ["programs", "For Programs"],
      ["guides", "Guides"],
      ["contact", "Contact Steve"],
      ["launch", "Launch App \u2192"],
    ];
    for (const path of ["/", "/learn", "/learn/how-to-track-stats"]) expect(navItems(reactHeader(path))).toEqual(expected);
    expect(navItems(renderSiteHeader(options))).toEqual(expected);
  });
  it("top nav differs between the homepage and the guides pages only in the two section links", () => {
    const home = reactHeader("/");
    expect(home).toContain('href="#features"');
    expect(home).toContain('href="#program"');
    expect(home.replace('href="#features"', 'href="/#features"').replace('href="#program"', 'href="/#program"')).toBe(
      reactHeader("/learn"),
    );
  });
});
