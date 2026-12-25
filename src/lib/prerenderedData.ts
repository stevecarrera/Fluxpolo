// Reads the guide content out of a prerendered page before React replaces it,
// so the first React render shows the same content instead of a loading state.

export interface PrerenderedGuideCard {
  slug: string;
  title: string;
  description: string | null;
}

export interface PrerenderedArticle {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  content_html: string;
  published_at: string | null;
}

let guides: PrerenderedGuideCard[] | null = null;
let article: PrerenderedArticle | null = null;

const text = (el: Element | null | undefined) => el?.textContent?.trim() ?? "";

/** Call once before the app renders. Safe on pages that were not prerendered. */
export function capturePrerendered(doc: Document = document, pathname: string = window.location.pathname): void {
  guides = null;
  article = null;
  try {
    const root = doc.querySelector("#root > .fp-site[data-fp-prerendered]");
    if (!root) return;
    const kind = root.getAttribute("data-fp-prerendered");
    if (kind === "guides") {
      const cards = Array.from(root.querySelectorAll('.guide-card a[href^="/learn/"]'));
      const found = cards
        .map((card) => ({
          slug: decodeURIComponent((card.getAttribute("href") ?? "").slice("/learn/".length)),
          title: text(card.querySelector("h2")),
          description: text(card.querySelector("p")) || null,
        }))
        .filter((card) => card.slug && card.title);
      if (found.length > 0) guides = found;
    } else if (kind === "article") {
      const slug = pathname.replace(/\/+$/, "").replace(/\.html$/, "").split("/").pop() ?? "";
      const title = text(root.querySelector("article.article h1"));
      const body = root.querySelector("article.article .article-body");
      if (!slug || !title || !body) return;
      article = {
        id: `prerendered-${slug}`,
        slug,
        title,
        description: doc.head.querySelector('meta[name="description"]')?.getAttribute("content") || null,
        content_html: body.innerHTML,
        published_at: root.querySelector("article.article time")?.getAttribute("datetime") || null,
      };
    }
  } catch {
    // A page that cannot be read simply loads its data the normal way.
  }
}

export const getPrerenderedGuides = (): PrerenderedGuideCard[] | undefined => guides ?? undefined;

export const getPrerenderedArticle = (slug: string | undefined): PrerenderedArticle | undefined =>
  article && slug && article.slug === slug ? article : undefined;
