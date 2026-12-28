import { Link } from "react-router-dom";
import { GUIDES_TITLE } from "@/lib/seoSchema";
import {
  ARROW_RIGHT,
  GUIDES_EMPTY,
  GUIDES_INTRO,
  GUIDES_KICKER,
  GUIDES_SHEET_LINK_HREF,
  GUIDES_SHEET_LINK_LABEL,
  READ_GUIDE_LABEL,
  cardNumber,
} from "@/lib/siteContent";
import "./site.css";

export interface GuideCard {
  slug: string;
  title: string;
  description: string | null;
}

/** Main area of /learn. Mirrored by renderGuidesIndexBody in src/lib/prerenderHtml.ts. */
export function GuidesIndex({ posts, isLoading = false }: { posts: GuideCard[]; isLoading?: boolean }) {
  return (
    <main className="guides-main">
      <section className="page-head">
        <div className="k mono">
          <span className="sq" />
          {GUIDES_KICKER}
        </div>
        <h1>{GUIDES_TITLE}</h1>
        <p className="intro">{GUIDES_INTRO}</p>
        <Link className="head-link mono" to={GUIDES_SHEET_LINK_HREF}>
          {`${GUIDES_SHEET_LINK_LABEL} `}
          <span>{ARROW_RIGHT}</span>
        </Link>
      </section>
      <section className="guide-section" aria-label="All guides">
        {isLoading ? (
          <div className="guide-grid" aria-busy="true" aria-label="Loading guides">
            {[0, 1, 2].map((i) => (
              <div className="guide-card is-skeleton" key={i} aria-hidden="true">
                <div className="sk-inner">
                  <div className="sk sk-num" />
                  <div className="sk sk-title" />
                  <div className="sk sk-title short" />
                  <div className="sk sk-line" />
                  <div className="sk sk-line" />
                  <div className="sk sk-line short" />
                </div>
              </div>
            ))}
          </div>
        ) : posts.length > 0 ? (
          <div className="guide-grid">
            {posts.map((post, index) => (
              <article className="guide-card" key={post.slug}>
                <Link to={`/learn/${encodeURIComponent(post.slug)}`}>
                  <div className="num mono">
                    <b>{cardNumber(index)}</b>
                    <i />
                  </div>
                  <h2>{post.title}</h2>
                  {post.description && <p>{post.description}</p>}
                  <span className="more mono">
                    {`${READ_GUIDE_LABEL} `}
                    <span>{ARROW_RIGHT}</span>
                  </span>
                </Link>
              </article>
            ))}
          </div>
        ) : (
          <p className="guide-empty mono">{GUIDES_EMPTY}</p>
        )}
      </section>
    </main>
  );
}
