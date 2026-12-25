import { useEffect } from "react";
import { SITE_FONTS_ATTR, SITE_FONTS_HREF } from "@/lib/siteContent";

/**
 * Loads the public site fonts (Archivo with its width axis, Geist Mono) once.
 * The link stays in place after the page unmounts, so moving between the homepage
 * and the guides never reloads the fonts. Prerendered pages already carry it.
 */
export function useSiteFonts() {
  useEffect(() => {
    if (document.head.querySelector(`link[${SITE_FONTS_ATTR}]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = SITE_FONTS_HREF;
    link.setAttribute(SITE_FONTS_ATTR, "");
    document.head.appendChild(link);
  }, []);
}
