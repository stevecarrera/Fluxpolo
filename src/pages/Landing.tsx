import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import DeviceShowcase from "@/components/landing/DeviceShowcase";
import XFollowGate from "@/components/landing/XFollowGate";
import { shouldShowXFollowGate } from "@/lib/xFollowGate";
import { ContactSteveButton } from "@/components/site/ContactSteve";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { FEATURES_SECTION_ID, PROGRAM_SECTION_ID } from "@/lib/siteContent";
import { scrollToHashTarget } from "@/lib/hashScroll";
import { useSiteFonts } from "@/hooks/useSiteFonts";
import "@/components/landing/landing.css";

const PAGE_TITLE = "FluxPolo | Water Polo Stat Tracking, Built for the Pool Deck";

const FEATURES = [
  {
    num: "01",
    title: "Quick Mode or Detailed Mode",
    body: "Coaching solo? Log stats in one tap and still capture clock times on goals, exclusions, and penalties for the scorebook. Have an assistant on stats? Switch to Detailed Mode for full shot detail.",
    points: ["One tap per stat", "Clock time on key calls", "Full detail for assistants"],
  },
  {
    num: "02",
    title: "Built for Water Polo",
    body: "Live 6-on-5 and 5-on-6 counters, automatic foul-out tracking at 3 exclusions, goalie substitutions, dual-role tracking across quarters, and overtime timeout rules.",
    points: ["6 on 5 / 5 on 6", "Foul-out at 3 exclusions", "Goalie substitutions"],
  },
  {
    num: "03",
    title: "Game & Season Exports",
    body: "Generate shareable FLUX game and season PDFs in one tap. College and community college teams also get CCCAA/3C2A stat sheets in CSV, Excel, and Print.",
    points: ["FLUX game + season PDF", "CCCAA / 3C2A sheets"],
  },
  {
    num: "04",
    title: "Pool-Ready Reliability",
    body: "Runs on your phone hotspot or pool Wi-Fi, with automatic offline backup and auto-sync if the indoor signal drops mid-game.",
    points: ["Hotspot or pool Wi-Fi", "Offline backup", "Auto-sync on reconnect"],
  },
];

const PROGRAM_POINTS = [
  "Unlimited games, players, and opponents",
  "Head coach and assistant coach access",
  "Full game and season analytics",
  "All exports included",
];

const PROOF = ["24 College Programs", "70+ Teams", "400+ Tracked Games", "iPad + iPhone + Web"];

export default function Landing() {
  const { user } = useAuth();
  const { hash, key } = useLocation();
  const [showXFollowGate, setShowXFollowGate] = useState(() => {
    let storage: Storage | undefined;
    try { storage = window.localStorage; } catch { /* Private browsing can deny access. */ }
    return shouldShowXFollowGate({ search: window.location.search, referrer: document.referrer, storage });
  });

  // Forward OAuth errors to auth page where error handling lives
  useEffect(() => {
    if (window.location.hash.includes("error=")) {
      window.location.href = `/app/auth${window.location.hash}`;
    }
  }, []);

  // Arriving with a section hash (for example from the guides pages) scrolls to that section
  useEffect(() => scrollToHashTarget(hash), [hash, key]);

  // Page title while the landing page is mounted
  useEffect(() => {
    const previous = document.title;
    document.title = PAGE_TITLE;
    return () => {
      document.title = previous;
    };
  }, []);

  // Archivo with its width axis and Geist Mono, shared with the guides pages
  useSiteFonts();

  return (
    <div className="fp-landing">
      {showXFollowGate && <XFollowGate onUnlock={() => setShowXFollowGate(false)} />}
      <SiteHeader />

      {user && (
        <div className="welcome mono">
          <span>Welcome back!</span>
          <Link to="/app">
            Launch App <span>{"\u2192"}</span>
          </Link>
        </div>
      )}

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow mono">
            <span className="sq" />
            FluxPolo &nbsp;/&nbsp; Water Polo Stats &nbsp;/&nbsp; Built by a Coach
          </div>
          <h1>
            Water polo stat tracking, <span className="accent">built for the pool deck</span>
          </h1>
          <p className="sub">
            Built by a coach, for coaches. Track games live from your iPad or phone, keep your eyes on the pool, and
            export clean game and season stats in seconds.
          </p>
          <div className="ctas">
            <Link className="btn primary" to="/app/auth">
              Get Started <span className="arr">{"\u2192"}</span>
            </Link>
            <ContactSteveButton className="btn secondary" />
          </div>
          <div className="hero-meta mono">
            IPAD {"\u00b7"} IPHONE {"\u00b7"} ANDROID {"\u00b7"} LAPTOP {"\u00b7"} NOTHING TO DOWNLOAD
          </div>
        </div>
        <DeviceShowcase />
      </section>

      <section className="proof">
        {PROOF.map((item) => (
          <div key={item}>{item}</div>
        ))}
      </section>

      <section className="section" id={FEATURES_SECTION_ID}>
        <div className="shead">
          <div>
            <div className="k mono">02 &nbsp;/&nbsp; What it does</div>
            <h2>Everything a coach needs poolside</h2>
          </div>
          <p>
            Track as much or as little as you want, from one-tap Quick Mode to full shot detail, then export clean
            stats the moment the game ends.
          </p>
        </div>
        <div className="features">
          {FEATURES.map((f) => (
            <div className="feat" key={f.num}>
              <div className="num mono">
                <b>{f.num}</b>
                <i />
              </div>
              <h3>{f.title}</h3>
              <p>{f.body}</p>
              <ul>
                {f.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="band" id={PROGRAM_SECTION_ID}>
        <div className="inner">
          <div>
            <div className="k mono">
              <span className="sq" />
              03 &nbsp;/&nbsp; Your program
            </div>
            <h2>Built for your whole program</h2>
            <p className="lead">
              Set up your roster once and track every game of the season, with room for your head coach, assistants,
              and team managers.
            </p>
            <div className="ctas">
              <Link className="btn primary" to="/app/auth">
                Get Started <span className="arr">{"\u2192"}</span>
              </Link>
              <ContactSteveButton className="btn secondary" id="contact" />
            </div>
          </div>
          <ul>
            {PROGRAM_POINTS.map((point, i) => (
              <li key={point}>
                <span>{String(i + 1).padStart(2, "0")}</span>
                {point}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
