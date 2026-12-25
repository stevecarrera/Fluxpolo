// Shared list of the head tags that pages are allowed to change.
// Used by the useDocumentHead hook and by the build-time prerender.

export const HEAD_DEFAULTS_ID = "fp-head-defaults";
export const JSON_LD_ATTR = "data-fp-seo";

export const MANAGED_META = [
  { key: "description", attr: "name", name: "description" },
  { key: "robots", attr: "name", name: "robots" },
  { key: "ogTitle", attr: "property", name: "og:title" },
  { key: "ogDescription", attr: "property", name: "og:description" },
  { key: "ogUrl", attr: "property", name: "og:url" },
  { key: "ogType", attr: "property", name: "og:type" },
  { key: "ogImage", attr: "property", name: "og:image" },
  { key: "twitterCard", attr: "name", name: "twitter:card" },
  { key: "twitterTitle", attr: "name", name: "twitter:title" },
  { key: "twitterDescription", attr: "name", name: "twitter:description" },
] as const;

export type MetaKey = (typeof MANAGED_META)[number]["key"];

export type HeadDefaults = {
  title: string | null;
  canonical: string | null;
} & Record<MetaKey, string | null>;

export function emptyHeadDefaults(): HeadDefaults {
  const defaults = { title: null, canonical: null } as HeadDefaults;
  for (const tag of MANAGED_META) defaults[tag.key] = null;
  return defaults;
}
