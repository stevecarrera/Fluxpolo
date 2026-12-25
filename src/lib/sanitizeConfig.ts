// Allowed tags and attributes for article HTML. Shared by the in-app sanitizer and the build-time prerender.
export const SANITIZE_CONFIG = {
  ALLOWED_TAGS: [
    "p", "h1", "h2", "h3", "h4", "h5", "h6",
    "ul", "ol", "li", "a", "strong", "em", "b", "i",
    "blockquote", "code", "pre", "br", "hr",
    "span", "div", "img", "figure", "figcaption",
    "table", "thead", "tbody", "tr", "th", "td",
  ],
  ALLOWED_ATTR: ["href", "target", "rel", "src", "alt", "class", "id"],
};
