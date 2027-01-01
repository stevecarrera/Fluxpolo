import { CONTACT_EMAIL, CONTACT_MAILTO } from "@/lib/contact";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import fluxLogo from "@/assets/flux-logo.png";

export default function Terms() {
  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border/40 bg-background/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <Link to="/">
            <img src={fluxLogo} alt="FluxPolo" className="h-16" />
          </Link>
          <Link to="/app">
            <Button variant="outline">Launch App</Button>
          </Link>
        </div>
      </header>

      {/* Content */}
      <main className="container mx-auto px-4 py-12 max-w-4xl">
        <div className="prose prose-slate dark:prose-invert max-w-none">
          <h1 className="text-4xl font-bold mb-4 text-foreground">Terms of Service</h1>
          <p className="text-sm text-muted-foreground mb-8">Last updated: November 19, 2025</p>

          <div className="space-y-8 text-foreground">
            <p>
              Welcome to FluxPolo ("Service," "we," "us," "our"). By using FluxPolo at{" "}
              <a href="https://fluxpolo.com" className="text-primary hover:underline">https://fluxpolo.com</a> or{" "}
              <a href="https://app.fluxpolo.com" className="text-primary hover:underline">https://app.fluxpolo.com</a>, you agree to these Terms of Service.
            </p>

            <p>If you do not agree, please do not use the Service.</p>

            <section>
              <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">1. Purpose of the Service</h2>
              <p>FluxPolo is a statistics-tracking tool for water polo coaches and team staff. It is not intended for minors or for fan use.</p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">2. Accounts</h2>
              <p>To use FluxPolo, coaches must create an account. You agree to:</p>
              <ul className="list-disc pl-6 space-y-2 my-4">
                <li>Provide accurate information</li>
                <li>Keep login information secure</li>
                <li>Use the Service only for lawful purposes</li>
                <li>Be responsible for activity under your account</li>
              </ul>
              <p>FluxPolo may suspend accounts for misuse.</p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">3. Team Data and Responsibilities</h2>
              <p>Team owners control:</p>
              <ul className="list-disc pl-6 space-y-2 my-4">
                <li>Player entries</li>
                <li>Game data</li>
                <li>Collaborator access</li>
              </ul>
              <p>You are responsible for ensuring that data you enter does not violate privacy rights of your athletes or opponents.</p>
              <p>FluxPolo is not responsible for data entered incorrectly.</p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">4. Payments and Season Passes</h2>
              <p>FluxPolo may offer paid access such as:</p>
              <ul className="list-disc pl-6 space-y-2 my-4">
                <li>Seasonal passes</li>
                <li>Yearly access</li>
                <li>Multi-team plans</li>
              </ul>
              <p>Payments are non-refundable unless required by law.</p>
              <p>Plans do not auto-renew unless explicitly stated.</p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">5. Acceptable Use</h2>
              <p>You agree not to:</p>
              <ul className="list-disc pl-6 space-y-2 my-4">
                <li>Reverse engineer the service</li>
                <li>Attempt unauthorized access</li>
                <li>Abuse, harass, or impersonate others</li>
                <li>Upload malicious or harmful content</li>
                <li>Share data that you do not have rights to share</li>
              </ul>
              <p>Violation may result in service suspension.</p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">6. Availability</h2>
              <p>We aim for high reliability but do not guarantee:</p>
              <ul className="list-disc pl-6 space-y-2 my-4">
                <li>Uninterrupted access</li>
                <li>Perfect performance</li>
                <li>Complete data accuracy</li>
              </ul>
              <p>Users are encouraged to export backups regularly.</p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">7. Disclaimer</h2>
              <p>FluxPolo is provided "as is" without warranties of any kind, express or implied.</p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">8. Limitation of Liability</h2>
              <p>To the fullest extent permitted by law:</p>
              <ul className="list-disc pl-6 space-y-2 my-4">
                <li>FluxPolo is not liable for indirect or incidental damages</li>
                <li>Maximum liability is limited to the amount paid for the Service in the previous 12 months</li>
              </ul>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">9. Termination</h2>
              <p>We may suspend or terminate accounts for:</p>
              <ul className="list-disc pl-6 space-y-2 my-4">
                <li>Abuse</li>
                <li>Security concerns</li>
                <li>Breaches of these Terms</li>
              </ul>
              <p>Users may delete their accounts and data at any time.</p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">10. Changes to Terms</h2>
              <p>We may update these Terms. Updated versions will be posted with a revised "Last updated" date.</p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">11. Contact</h2>
              <p>For questions about these Terms, contact:</p>
              <p className="mt-2">
                <strong>FluxPolo</strong>
                <br />
                <a href={CONTACT_MAILTO} className="text-primary hover:underline">
                  {CONTACT_EMAIL}
                </a>
              </p>
            </section>
          </div>

          <div className="mt-12 pt-8 border-t border-border">
            <Link to="/">
              <Button variant="outline">Back to Home</Button>
            </Link>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/40 py-8 mt-16">
        <div className="container mx-auto px-4">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 text-sm text-muted-foreground">
            <p>© {new Date().getFullYear()} FluxPolo</p>
            <span className="hidden sm:inline">|</span>
            <Link to="/privacy" className="hover:text-primary transition-colors">
              Privacy Policy
            </Link>
            <span className="hidden sm:inline">|</span>
            <Link to="/terms" className="hover:text-primary transition-colors">
              Terms of Service
            </Link>
            <span className="hidden sm:inline">|</span>
            <Link to="/learn" className="hover:text-primary transition-colors">
              Coaching Guides
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
