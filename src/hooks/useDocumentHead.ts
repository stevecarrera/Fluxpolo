import { useEffect } from 'react';
import { HEAD_DEFAULTS_ID, JSON_LD_ATTR, MANAGED_META, emptyHeadDefaults, type HeadDefaults, type MetaKey } from '@/lib/headTags';
import { buildCanonicalUrl, serializeJsonLd } from '@/lib/seoSchema';

interface DocumentHeadOptions {
  title: string;
  description?: string;
  canonicalUrl?: string;
  robots?: string;
  /** Open Graph type: "article" for posts, "website" otherwise. */
  ogType?: 'website' | 'article';
  /** schema.org data for the page: one object, or several as an array or @graph. */
  jsonLd?: unknown;
}

const FALLBACK_TITLE = 'FluxPolo - Water Polo Stats Tracking';
const JSON_LD_SELECTOR = `script[type="application/ld+json"][${JSON_LD_ATTR}]`;

// The head values the site ships with. A prerendered guide page carries them in a small
// JSON block, because its own head already holds that guide's values.
function readDefaults(): HeadDefaults {
  const defaults = emptyHeadDefaults();
  if (typeof document === 'undefined') return defaults;
  const embedded = document.getElementById(HEAD_DEFAULTS_ID)?.textContent;
  if (embedded) {
    try {
      return { ...defaults, ...JSON.parse(embedded) };
    } catch {
      // Fall through to reading the live head.
    }
  }
  defaults.title = document.title || null;
  defaults.canonical = document.head.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null;
  for (const tag of MANAGED_META) {
    defaults[tag.key] = document.head.querySelector(`meta[${tag.attr}="${tag.name}"]`)?.getAttribute('content') ?? null;
  }
  return defaults;
}

const DEFAULTS = readDefaults();

function setMeta(attr: string, name: string, content: string | null) {
  let el = document.head.querySelector(`meta[${attr}="${name}"]`);
  if (content === null) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function applyMeta(values: Partial<Record<MetaKey, string | null>>) {
  for (const tag of MANAGED_META) {
    if (tag.key in values) setMeta(tag.attr, tag.name, values[tag.key] ?? null);
  }
}

function setCanonical(href: string | null) {
  let link = document.head.querySelector('link[rel="canonical"]');
  if (href === null) {
    link?.remove();
    return;
  }
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function setJsonLd(text: string | null) {
  document.head.querySelectorAll(JSON_LD_SELECTOR).forEach((el) => el.remove());
  if (text === null) return;
  const script = document.createElement('script');
  script.setAttribute('type', 'application/ld+json');
  script.setAttribute(JSON_LD_ATTR, '');
  script.textContent = text;
  document.head.appendChild(script);
}

/** Points the canonical link and og:url at the given site path. */
export function setPageUrl(path: string) {
  const url = buildCanonicalUrl(path);
  setCanonical(url);
  setMeta('property', 'og:url', url);
}

export function useDocumentHead({
  title,
  description,
  canonicalUrl,
  robots = 'index, follow',
  ogType = 'website',
  jsonLd,
}: DocumentHeadOptions) {
  const jsonLdText = jsonLd ? serializeJsonLd(jsonLd) : null;

  useEffect(() => {
    const url = canonicalUrl ?? buildCanonicalUrl(window.location.pathname);
    const pageDescription = description ?? DEFAULTS.description;
    const socialDescription = description ?? DEFAULTS.ogDescription ?? DEFAULTS.description;

    document.title = title;
    setCanonical(url);
    applyMeta({
      description: pageDescription,
      robots,
      ogTitle: title,
      ogDescription: socialDescription,
      ogUrl: url,
      ogType,
      twitterCard: DEFAULTS.twitterCard ?? 'summary_large_image',
      twitterTitle: title,
      twitterDescription: socialDescription,
    });
    // The share image is the one index.html ships with; put it back if something removed it.
    if (DEFAULTS.ogImage && !document.head.querySelector('meta[property="og:image"]')) {
      setMeta('property', 'og:image', DEFAULTS.ogImage);
    }
    setJsonLd(jsonLdText);

    return () => {
      // Restore site defaults, using the current route when the shell has no canonical.
      document.title = DEFAULTS.title ?? FALLBACK_TITLE;
      const restoredUrl = DEFAULTS.canonical ?? buildCanonicalUrl(window.location.pathname);
      setCanonical(restoredUrl);
      const { title: _title, canonical: _canonical, ogImage: _ogImage, ...metaDefaults } = DEFAULTS;
      applyMeta({ ...metaDefaults, ogUrl: DEFAULTS.ogUrl ?? restoredUrl });
      setJsonLd(null);
    };
  }, [title, description, canonicalUrl, robots, ogType, jsonLdText]);
}
