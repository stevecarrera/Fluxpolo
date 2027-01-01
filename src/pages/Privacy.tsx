import { CONTACT_EMAIL, CONTACT_MAILTO } from "@/lib/contact";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import fluxLogo from "@/assets/flux-logo.png";

export default function Privacy() {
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
          <h1 className="text-4xl font-bold mb-4 text-foreground">Privacy Policy</h1>
          <p className="text-sm text-muted-foreground mb-8">Last updated: November 18, 2025</p>

          <div className="space-y-8 text-foreground">
            <p>
              FluxPolo ("we," "us," "our") provides a statistics-tracking platform for water polo coaches. This Privacy Policy explains how we collect, use, and protect information when you use FluxPolo at{" "}
              <a href="https://fluxpolo.com" className="text-primary hover:underline">https://fluxpolo.com</a> and{" "}
              <a href="https://app.fluxpolo.com" className="text-primary hover:underline">https://app.fluxpolo.com</a>.
            </p>

            <p>By using FluxPolo, you agree to the practices described below.</p>

            <section>
              <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">1. Information We Collect</h2>
              
              <h3 className="text-xl font-semibold mt-6 mb-3 text-foreground">1.1 Account Information</h3>
              <p>When coaches create an account, we collect:</p>
              <ul className="list-disc pl-6 space-y-2 my-4">
                <li>Name (optional)</li>
                <li>Email address</li>
                <li>Password (encrypted; we never see it)</li>
                <li>Team name and program information</li>
              </ul>
              <p>FluxPolo is intended for use by coaches and team staff. Student-athletes do not create accounts.</p>

              <h3 className="text-xl font-semibold mt-6 mb-3 text-foreground">1.2 Team and Game Data</h3>
              <p>Coaches may enter team-related information such as:</p>
              <ul className="list-disc pl-6 space-y-2 my-4">
                <li>Player names and jersey/cap numbers</li>
                <li>Opponents</li>
                <li>Game dates, scores, and events</li>
              </ul>
              <p>All data is owned by the team/program that entered it.</p>

              <h3 className="text-xl font-semibold mt-6 mb-3 text-foreground">1.3 Device Information</h3>
              <p>We automatically collect:</p>
              <ul className="list-disc pl-6 space-y-2 my-4">
                <li>Browser type</li>
                <li>Device type</li>
                <li>IP address (for security)</li>
                <li>Basic analytics to improve performance</li>
              </ul>

              <h3 className="text-xl font-semibold mt-6 mb-3 text-foreground">1.4 Offline Storage</h3>
              <p>
                FluxPolo supports offline use. Certain data may be stored temporarily on your device using local storage or IndexedDB until it reconnects to sync.
              </p>
              <p>We never access device photos, contacts, or personal files.</p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">2. How We Use Information</h2>
              <p>We use collected information to:</p>
              <ul className="list-disc pl-6 space-y-2 my-4">
                <li>Provide the FluxPolo service</li>
                <li>Securely authenticate users</li>
                <li>Sync game data across devices</li>
                <li>Improve product performance</li>
                <li>Respond to support requests</li>
              </ul>
              <p className="font-semibold mt-4">We do not sell personal data.</p>
              <p className="font-semibold">We do not run advertisements.</p>
              <p className="font-semibold">We do not use athlete data for AI training.</p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">3. How We Share Information</h2>
              <p>We only share information:</p>
              <ul className="list-disc pl-6 space-y-2 my-4">
                <li>With service providers such as Supabase (database, authentication)</li>
                <li>When required by law (rare)</li>
                <li>With collaborators invited by a team owner (e.g., assistant coaches)</li>
              </ul>
              <p>We do not share, sell, or license team data to third parties.</p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">4. Data Ownership</h2>
              <p>Teams own their statistics and game data.</p>
              <p>Coaches can export or delete their data at any time.</p>
              <p>Deleting a team permanently removes related players, games, and statistics from our system.</p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">5. Data Security</h2>
              <p>FluxPolo uses:</p>
              <ul className="list-disc pl-6 space-y-2 my-4">
                <li>HTTPS encryption</li>
                <li>Supabase Row-Level-Security (RLS)</li>
                <li>Restricted team-based access</li>
                <li>Secure password hashing</li>
                <li>Role-based permissions for collaborators</li>
              </ul>
              <p>No system is 100% secure, but we take industry-standard steps to protect your data.</p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">6. Children's Privacy</h2>
              <p>FluxPolo is not intended for use by minors.</p>
              <p>Only coaches and program staff may create accounts. Player profiles should be entered by adults.</p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">7. Your Rights</h2>
              <p>You may:</p>
              <ul className="list-disc pl-6 space-y-2 my-4">
                <li>Access your data</li>
                <li>Correct inaccurate information</li>
                <li>Export your data</li>
                <li>Delete your account</li>
                <li>Request deletion of team data</li>
              </ul>
              <p>
                Contact us at{" "}
                <a href={CONTACT_MAILTO} className="text-primary hover:underline">
                  {CONTACT_EMAIL}
                </a>{" "}
                for any privacy-related requests.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">8. Changes to This Policy</h2>
              <p>We may update this Privacy Policy. If we make material changes, we will update the "Last Updated" date and notify users.</p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">9. Contact</h2>
              <p>For questions about privacy, contact:</p>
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
