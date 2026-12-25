import { Link } from "react-router-dom";
import { sanitizeHtml } from "@/lib/sanitize";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { ContactSteveButton } from "@/components/site/ContactSteve";
import { useSiteFonts } from "@/hooks/useSiteFonts";
import { AUTHOR_NAME } from "@/lib/seoSchema";
import {
  ARROW_RIGHT,
  ARTICLE_BACK_LABEL,
  ARTICLE_MISSING_BODY,
  ARTICLE_MISSING_TITLE,
  CTA_BODY,
  CTA_BUTTON_HREF,
  CTA_BUTTON_LABEL,
  CTA_KICKER,
  CTA_TITLE,
  formatGuideDate,
  prepareArticleHtml,
} from "@/lib/siteContent";
import "@/components/site/site.css";

interface BackLink {
  to: string;
  label: string;
}

interface ArticleLayoutProps {
  children: React.ReactNode;
  backLink?: BackLink;
  previewBanner?: React.ReactNode;
  /** The closing call to action. On by default. */
  showCta?: boolean;
}

const DEFAULT_BACK_LINK: BackLink = { to: "/learn", label: ARTICLE_BACK_LABEL };

/** Closing call to action of a guide. Mirrored by renderArticleCta in src/lib/prerenderHtml.ts. */
export const ArticleCta = () => (
  <section className="cta-band" aria-labelledby="fp-article-cta-title">
    <div className="inner">
      <div className="k mono">
        <span className="sq" />
        {CTA_KICKER}
      </div>
      <h2 id="fp-article-cta-title">{CTA_TITLE}</h2>
      <p className="lead">{CTA_BODY}</p>
      <div className="ctas">
        <Link className="btn primary" to={CTA_BUTTON_HREF}>
          {`${CTA_BUTTON_LABEL} `}
          <span className="arr">{ARROW_RIGHT}</span>
        </Link>
        <ContactSteveButton className="btn secondary" />
      </div>
    </div>
  </section>
);

/** Page frame of a guide. Mirrored by renderArticleBody in src/lib/prerenderHtml.ts. */
export const ArticleLayout = ({
  children,
  backLink = DEFAULT_BACK_LINK,
  previewBanner,
  showCta = true,
}: ArticleLayoutProps) => {
  useSiteFonts();
  return (
    <>
      {/* Outside .fp-site so the admin banner keeps the app's own styling. */}
      {previewBanner}
      <div className="fp-site">
        <SiteHeader />
        <main className="article-main">
          <div className="article-wrap">
            <Link className="crumb mono" to={backLink.to}>
              {backLink.label}
            </Link>
            {children}
          </div>
          {showCta && <ArticleCta />}
        </main>
        <SiteFooter showContact />
      </div>
    </>
  );
};

export const ArticleContent = ({
  title,
  publishedAt,
  contentHtml,
  showUnpublished = false,
  author = AUTHOR_NAME,
}: {
  title: string;
  publishedAt?: string | null;
  contentHtml: string;
  showUnpublished?: boolean;
  author?: string;
}) => {
  const date = formatGuideDate(publishedAt);

  return (
    <article className="article">
      <h1>{title}</h1>
      <p className="byline mono">
        {date ? (
          <time dateTime={publishedAt ?? undefined}>{date}</time>
        ) : showUnpublished ? (
          <span>Not published yet</span>
        ) : null}
        <span className="by">{`by ${author}`}</span>
      </p>
      <div className="article-body" dangerouslySetInnerHTML={{ __html: prepareArticleHtml(sanitizeHtml(contentHtml)) }} />
    </article>
  );
};

export const ArticleSkeleton = () => (
  <div className="article article-skeleton" aria-busy="true" aria-label="Loading guide">
    <div className="sk sk-h1" />
    <div className="sk sk-h1 short" />
    <div className="sk sk-byline" />
    <div className="sk sk-line" />
    <div className="sk sk-line" />
    <div className="sk sk-line short" />
    <div className="sk sk-line" />
    <div className="sk sk-line short" />
  </div>
);

export const ArticleNotFound = ({ backLink = DEFAULT_BACK_LINK }: { backLink?: BackLink }) => (
  <div className="article article-missing">
    <h1>{ARTICLE_MISSING_TITLE}</h1>
    <p>{ARTICLE_MISSING_BODY}</p>
    <Link className="btn primary" to={backLink.to}>
      {backLink.label}
    </Link>
  </div>
);
