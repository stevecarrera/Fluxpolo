import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { setPageUrl } from "@/hooks/useDocumentHead";

/**
 * Keeps the canonical link and og:url pointed at the page being shown.
 * The shared HTML shell has no canonical, so this supplies one on every route.
 * Pages that set their own canonical (the guides) run after this and win.
 */
export function CanonicalSync() {
  const { pathname } = useLocation();
  useEffect(() => {
    setPageUrl(pathname);
  }, [pathname]);
  return null;
}
