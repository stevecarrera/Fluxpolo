import { Link } from "react-router-dom";
import fluxLogoBlack from "@/assets/flux-logo-black.png";
import { ContactSteveButton } from "./ContactSteve";
import { FOOTER_COPY, FOOTER_LINKS, LOGO_ALT, LOGO_HEIGHT, LOGO_WIDTH } from "@/lib/siteContent";
import "./site.css";

/**
 * Footer shared by the homepage and the guides pages. Mirrored by renderSiteFooter in
 * src/lib/prerenderHtml.ts. showContact adds a Contact Steve link, for pages whose
 * mobile top bar has no room for it.
 */
export function SiteFooter({ showContact = false }: { showContact?: boolean }) {
  return (
    <footer className="fp-foot">
      <img src={fluxLogoBlack} alt={LOGO_ALT} width={LOGO_WIDTH} height={LOGO_HEIGHT} />
      <div className="foot-meta mono">
        <span>{FOOTER_COPY}</span>
        <nav className="foot-links" aria-label="Footer">
          {FOOTER_LINKS.map((link) => (
            <Link key={link.href} to={link.href}>
              {link.label}
            </Link>
          ))}
          {showContact && <ContactSteveButton className="contact" />}
        </nav>
      </div>
    </footer>
  );
}
