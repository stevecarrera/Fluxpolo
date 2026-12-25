// Scrolls to the element a URL hash names, for arrivals such as /#program.

const SECTION_ID = /^[A-Za-z][\w-]*$/;
const FIND_RETRY_MS = 50;
const FIND_ATTEMPTS = 20;
const SETTLE_MS = 150;
const SETTLE_CHECKS = 14;

/** The element id in a hash, or null for anything else, such as OAuth hashes (#error=..., #access_token=...). */
export function hashTargetId(hash: string): string | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  let id = raw;
  try {
    id = decodeURIComponent(raw);
  } catch {
    return null;
  }
  return SECTION_ID.test(id) ? id : null;
}

/**
 * Scrolls the hash target into view once it exists and keeps it lined up for about two seconds
 * while fonts and layout settle, unless the visitor has started scrolling. Returns a cleanup function.
 */
export function scrollToHashTarget(hash: string): () => void {
  const id = hashTargetId(hash);
  if (!id) return () => {};

  let cancelled = false;
  let touched = false;
  let frame = 0;
  const timers: ReturnType<typeof setTimeout>[] = [];
  const markTouched = () => { touched = true; };
  const inputEvents = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
  inputEvents.forEach((name) => window.addEventListener(name, markTouched, { passive: true }));

  const reduced = !!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const scroll = (el: Element, behavior: ScrollBehavior) => el.scrollIntoView?.({ behavior, block: "start" });

  const attempt = (left: number) => {
    if (cancelled) return;
    const el = document.getElementById(id);
    if (!el) {
      if (left > 0) timers.push(setTimeout(() => attempt(left - 1), FIND_RETRY_MS));
      return;
    }
    scroll(el, reduced ? "auto" : "smooth");
    // Late fonts and images can move the section while or after the page scrolls. Until the layout
    // has had time to settle, line it up again whenever scrolling has stopped short of it,
    // unless the visitor has taken over.
    let lastY = window.scrollY;
    let checksLeft = SETTLE_CHECKS;
    const settle = () => {
      if (cancelled || touched || checksLeft-- <= 0) return;
      const idle = window.scrollY === lastY;
      lastY = window.scrollY;
      // The stylesheet may ask for a gap above the section (scroll-margin-top).
      const gap = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
      const top = el.getBoundingClientRect().top - gap;
      const page = document.documentElement;
      const canMove = top < 0 || window.scrollY + window.innerHeight < page.scrollHeight - 1;
      if (idle && Math.abs(top) > 2 && canMove) scroll(el, reduced ? "auto" : "smooth");
      timers.push(setTimeout(settle, SETTLE_MS));
    };
    timers.push(setTimeout(settle, SETTLE_MS));
  };
  frame = requestAnimationFrame(() => attempt(FIND_ATTEMPTS));

  return () => {
    cancelled = true;
    cancelAnimationFrame(frame);
    timers.forEach(clearTimeout);
    inputEvents.forEach((name) => window.removeEventListener(name, markTouched));
  };
}
