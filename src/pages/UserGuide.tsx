import { Button } from "@/components/ui/button";
import { ArrowLeft, Printer } from "lucide-react";
import { useNavigate } from "react-router-dom";
import fluxLogo from "@/assets/flux-logo-transparent.png";

export default function UserGuide() {
  const navigate = useNavigate();

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header - hidden when printing */}
      <header className="print:hidden sticky top-0 z-10 bg-background/95 backdrop-blur border-b border-border px-4 py-3">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
          <Button variant="outline" size="sm" onClick={handlePrint}>
            <Printer className="h-4 w-4 mr-2" />
            Print / Save PDF
          </Button>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-6 py-8 print:py-0 print:px-0">
        {/* Print Header */}
        <div className="flex items-center gap-4 mb-8 print:mb-4">
          <img src={fluxLogo} alt="FluxPolo" className="h-12 w-12 print:h-10 print:w-10" />
          <div>
            <h1 className="text-3xl font-bold text-foreground print:text-2xl">FluxPolo Quick Start Guide</h1>
            <p className="text-muted-foreground print:text-sm">Water Polo Stat Tracking Made Simple</p>
          </div>
        </div>

        <div className="space-y-8 print:space-y-4 text-foreground">
          {/* Getting Started */}
          <section>
            <h2 className="text-xl font-semibold mb-3 text-primary print:text-lg print:mb-2 border-b border-border pb-1">
              Getting Started
            </h2>
            <div className="grid gap-4 print:gap-2 md:grid-cols-3">
              <div className="bg-muted/50 rounded-lg p-4 print:p-2 print:bg-transparent print:border print:border-border">
                <div className="font-semibold text-primary mb-1">1. Create Your Team</div>
                <p className="text-sm text-muted-foreground">Enter team name, level (HS Girls/Boys, Club, College), and season.</p>
              </div>
              <div className="bg-muted/50 rounded-lg p-4 print:p-2 print:bg-transparent print:border print:border-border">
                <div className="font-semibold text-primary mb-1">2. Add Players</div>
                <p className="text-sm text-muted-foreground">Add jersey numbers and names. Mark goalies with the goalie toggle.</p>
              </div>
              <div className="bg-muted/50 rounded-lg p-4 print:p-2 print:bg-transparent print:border print:border-border">
                <div className="font-semibold text-primary mb-1">3. Create a Game</div>
                <p className="text-sm text-muted-foreground">Select opponent, date, and game type. Then start tracking!</p>
              </div>
            </div>
          </section>

          {/* Tracking Stats */}
          <section>
            <h2 className="text-xl font-semibold mb-3 text-primary print:text-lg print:mb-2 border-b border-border pb-1">
              Tracking Stats During a Game
            </h2>
            <div className="space-y-2 print:space-y-1">
              <div className="flex gap-3 items-start">
                <span className="bg-primary text-primary-foreground rounded-full w-6 h-6 flex items-center justify-center text-sm font-semibold shrink-0">1</span>
                <p className="text-sm"><strong>Select Period:</strong> Tap Q1, Q2, Q3, or Q4 at the top to set the current quarter.</p>
              </div>
              <div className="flex gap-3 items-start">
                <span className="bg-primary text-primary-foreground rounded-full w-6 h-6 flex items-center justify-center text-sm font-semibold shrink-0">2</span>
                <p className="text-sm"><strong>Tap a Player:</strong> Select any player tile to open their stat pad.</p>
              </div>
              <div className="flex gap-3 items-start">
                <span className="bg-primary text-primary-foreground rounded-full w-6 h-6 flex items-center justify-center text-sm font-semibold shrink-0">3</span>
                <p className="text-sm"><strong>Record Stats:</strong> Tap stat buttons (Goals, Assists, Steals, etc.) to record events.</p>
              </div>
              <div className="flex gap-3 items-start">
                <span className="bg-primary text-primary-foreground rounded-full w-6 h-6 flex items-center justify-center text-sm font-semibold shrink-0">4</span>
                <p className="text-sm"><strong>Enter Time:</strong> For goals and key events, enter the game clock time when prompted.</p>
              </div>
              <div className="flex gap-3 items-start">
                <span className="bg-primary text-primary-foreground rounded-full w-6 h-6 flex items-center justify-center text-sm font-semibold shrink-0">5</span>
                <p className="text-sm"><strong>Undo Mistakes:</strong> Use the undo button in Recent Events to correct errors.</p>
              </div>
            </div>
          </section>

          {/* Key Features */}
          <section>
            <h2 className="text-xl font-semibold mb-3 text-primary print:text-lg print:mb-2 border-b border-border pb-1">
              Key Features Quick Reference
            </h2>
            <div className="grid gap-3 print:gap-2 md:grid-cols-2">
              <div className="border border-border rounded-lg p-3 print:p-2">
                <div className="font-semibold mb-1">Goals</div>
                <p className="text-sm text-muted-foreground">Tap "Goals" → Select type (Regular, Ejection, 5M, Direct) → Enter time → Select assist player (optional)</p>
              </div>
              <div className="border border-border rounded-lg p-3 print:p-2">
                <div className="font-semibold mb-1">Exclusions</div>
                <p className="text-sm text-muted-foreground">"Earned Ex" = drew a foul (good), "Exclusion" = committed a foul (bad)</p>
              </div>
              <div className="border border-border rounded-lg p-3 print:p-2">
                <div className="font-semibold mb-1">Goalie Stats</div>
                <p className="text-sm text-muted-foreground">Saves, Goals Against (with shot type), 5M Saves, 5v6 Blocks</p>
              </div>
              <div className="border border-border rounded-lg p-3 print:p-2">
                <div className="font-semibold mb-1">6v5 Mode</div>
                <p className="text-sm text-muted-foreground">Toggle "6v5" to track extra-player offense situations</p>
              </div>
              <div className="border border-border rounded-lg p-3 print:p-2">
                <div className="font-semibold mb-1">Timeouts</div>
                <p className="text-sm text-muted-foreground">Tap "Timeout" button to record team timeouts with type</p>
              </div>
              <div className="border border-border rounded-lg p-3 print:p-2">
                <div className="font-semibold mb-1">Shot Tracking</div>
                <p className="text-sm text-muted-foreground">"Shot on Goal" = on frame, "Shot Miss" = wide/blocked, "Post/Bar" = hit post</p>
              </div>
            </div>
          </section>

          {/* Two Column Section */}
          <div className="grid md:grid-cols-2 gap-6 print:gap-4">
            {/* Offline Mode */}
            <section>
              <h2 className="text-xl font-semibold mb-3 text-primary print:text-lg print:mb-2 border-b border-border pb-1">
                Offline Mode
              </h2>
              <ol className="list-decimal list-inside space-y-1 text-sm">
                <li>Tap <strong>"Set Up Offline"</strong> before heading to the pool</li>
                <li>Track entire game without WiFi or cell service</li>
                <li>Stats auto-sync when you're back online</li>
                <li>Green badge = synced, Yellow badge = pending sync</li>
              </ol>
            </section>

            {/* Viewing Stats */}
            <section>
              <h2 className="text-xl font-semibold mb-3 text-primary print:text-lg print:mb-2 border-b border-border pb-1">
                Viewing & Exporting Stats
              </h2>
              <ol className="list-decimal list-inside space-y-1 text-sm">
                <li>Tap <strong>"Stats"</strong> button to view season totals</li>
                <li>Use game filter to view specific games</li>
                <li>Tap download button to export stats</li>
                <li>Sort columns by tapping headers</li>
              </ol>
            </section>
          </div>

          {/* Tips */}
          <section className="bg-primary/5 rounded-lg p-4 print:p-3 print:border print:border-primary/20">
            <h2 className="text-lg font-semibold mb-2 text-primary print:text-base">Pro Tips</h2>
            <ul className="list-disc list-inside space-y-1 text-sm">
              <li><strong>Before games:</strong> Set up offline mode and make sure all players are added</li>
              <li><strong>During games:</strong> Have one person dedicated to tracking for accuracy</li>
              <li><strong>After games:</strong> Review Recent Events to verify all stats before completing</li>
              <li><strong>For goalies:</strong> Use "Cap Switch" to quickly assign goalie stats to different players</li>
            </ul>
          </section>

          {/* Footer */}
          <footer className="text-center text-xs text-muted-foreground pt-4 border-t border-border print:pt-2">
            FluxPolo • Water Polo Stat Tracking • fluxpolo.com
          </footer>
        </div>
      </main>
    </div>
  );
}