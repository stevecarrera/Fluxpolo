// Copy and small helpers shared by the public site components and the build-time prerender,
// so the two cannot drift. Pure module: no browser APIs and no path aliases.

export const SITE_FONTS_HREF =
  "https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&family=Geist+Mono:wght@400;500;600;700&display=swap";
export const SITE_FONTS_ATTR = "data-fp-site-fonts";

export const LOGO_ALT = "FLUX";
export const LOGO_WIDTH = 687;
export const LOGO_HEIGHT = 300;

// Homepage sections the top nav links to. Landing.tsx puts these ids on the sections.
export const FEATURES_SECTION_ID = "features";
export const PROGRAM_SECTION_ID = "program";
export const NAV_FEATURES_LABEL = "Features";
export const NAV_PROGRAMS_LABEL = "For Programs";
export const NAV_GUIDES_LABEL = "Guides";
export const NAV_LAUNCH_LABEL = "Launch App";
export const ARROW_RIGHT = "\u2192";

export const FOOTER_COPY = "\u00a9 2026 FluxPolo. Built by Coach Steve Carrera, for water polo coaches.";
export const FOOTER_LINKS = [
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Service" },
  { href: "/learn", label: "Coaching Guides" },
  { href: "/printable-water-polo-stats-sheet", label: "Stats Sheet" },
];

export const GUIDES_KICKER = "01 \u00a0/\u00a0 Coaching Guides";
export const GUIDES_INTRO = "Guides, tips, and strategies for water polo coaches.";
export const GUIDES_SHEET_LINK_LABEL = "Printable Water Polo Stats Sheet";
export const GUIDES_SHEET_LINK_HREF = "/printable-water-polo-stats-sheet";
export const GUIDES_EMPTY = "No guides yet. Check back soon.";
export const READ_GUIDE_LABEL = "Read guide";

export const ARTICLE_BACK_LABEL = "\u2190 All Coaching Guides";
export const ARTICLE_MISSING_TITLE = "Guide not found";
export const ARTICLE_MISSING_BODY = "This guide does not exist or has been removed.";

export const CTA_KICKER = "Your next game";
export const CTA_TITLE = "Track your next game with FluxPolo";
export const CTA_BODY =
  "Log stats live from your iPad or phone, keep your eyes on the pool, and export clean game and season stats in seconds.";
export const CTA_BUTTON_LABEL = "Get Started";
export const CTA_BUTTON_HREF = "/app/auth";

/** Two digit card number: 1 becomes "01". */
export const cardNumber = (index: number) => String(index + 1).padStart(2, "0");

/** Long date in UTC, so the prerendered page and the app always print the same day. */
export function formatGuideDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}

/**
 * Keeps one h1 per page. The page prints the guide title as its h1, so a heading that opens
 * the stored article is dropped and any other h1 becomes an h2. Input must already be sanitized.
 */
export function prepareArticleHtml(html: string): string {
  return html
    .replace(/^\s*<h1\b[^>]*>[\s\S]*?<\/h1>/i, "")
    .replace(/<h1(\s[^>]*)?>/gi, "<h2$1>")
    .replace(/<\/h1>/gi, "</h2>");
}
