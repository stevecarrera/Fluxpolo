import { Link, useLocation } from "react-router-dom";
import fluxLogoBlack from "@/assets/flux-logo-black.png";
import { ContactSteveButton } from "./ContactSteve";
import {
  ARROW_RIGHT,
  FEATURES_SECTION_ID,
  LOGO_ALT,
  LOGO_HEIGHT,
  LOGO_WIDTH,
  NAV_FEATURES_LABEL,
  NAV_GUIDES_LABEL,
  NAV_LAUNCH_LABEL,
  NAV_PROGRAMS_LABEL,
  PROGRAM_SECTION_ID,
} from "@/lib/siteContent";
import "./site.css";

/** A link to a homepage section: an in-page anchor on the homepage, "/#id" everywhere else. */
function SectionLink({ className, id, label, onHome }: { className?: string; id: string; label: string; onHome: boolean }) {
  if (onHome) {
    return (
      <a className={className} href={`#${id}`}>
        {label}
      </a>
    );
  }
  return (
    <Link className={className} to={{ pathname: "/", hash: `#${id}` }}>
      {label}
    </Link>
  );
}

/**
 * The one top bar of the public site: homepage, guides list and guide articles.
 * Mirrored by renderSiteHeader in src/lib/prerenderHtml.ts and styled in site.css (.site-nav).
 */
export function SiteHeader() {
  const onHome = useLocation().pathname === "/";
  return (
    <header className="site-nav">
      <Link className="logo-link" to="/">
        <img className="logo" src={fluxLogoBlack} alt={LOGO_ALT} width={LOGO_WIDTH} height={LOGO_HEIGHT} />
      </Link>
      <nav aria-label="Main">
        <SectionLink id={FEATURES_SECTION_ID} label={NAV_FEATURES_LABEL} onHome={onHome} />
        <SectionLink className="programs" id={PROGRAM_SECTION_ID} label={NAV_PROGRAMS_LABEL} onHome={onHome} />
        <Link className="guides" to="/learn">
          {NAV_GUIDES_LABEL}
        </Link>
        <ContactSteveButton className="contact" />
        <Link className="launch" to="/app">
          {`${NAV_LAUNCH_LABEL} `}
          <span>{ARROW_RIGHT}</span>
        </Link>
      </nav>
    </header>
  );
}
