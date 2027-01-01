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
                <p className="text-sm text-muted-foreground">Enter Team Name, Level (14U, 16U, 18U, Varsity, JV, Club, College, or Community College), and Season, then tap "Create Team".</p>
              </div>
              <div className="bg-muted/50 rounded-lg p-4 print:p-2 print:bg-transparent print:border print:border-border">
                <div className="font-semibold text-primary mb-1">2. Add Players</div>
                <p className="text-sm text-muted-foreground">In Settings, open Player Management and enter a Cap # (names are optional). Check "Goalie" for goalies, or use "Bulk Add" to add several caps at once.</p>
              </div>
              <div className="bg-muted/50 rounded-lg p-4 print:p-2 print:bg-transparent print:border print:border-border">
                <div className="font-semibold text-primary mb-1">3. Create a Game</div>
                <p className="text-sm text-muted-foreground">Tap "New Game" ("New" on phones), select an opponent and date, optionally choose a game type, and tap "Create Game". Then choose Quick Mode or Detailed Mode and tap "Start Scoring Now".</p>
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
                <p className="text-sm"><strong>Select Period:</strong> Check TRACKING to see the current quarter. Tap "End Quarter" to move to the next one, or "View All Quarters" to choose another. In Q4, tap "End Q4" to start overtime or end the game.</p>
              </div>
              <div className="flex gap-3 items-start">
                <span className="bg-primary text-primary-foreground rounded-full w-6 h-6 flex items-center justify-center text-sm font-semibold shrink-0">2</span>
                <p className="text-sm"><strong>Tap a Player:</strong> Select any player tile to open their stat pad.</p>
              </div>
              <div className="flex gap-3 items-start">
                <span className="bg-primary text-primary-foreground rounded-full w-6 h-6 flex items-center justify-center text-sm font-semibold shrink-0">3</span>
                <p className="text-sm"><strong>Record Stats:</strong> Tap stat buttons (Goals, Assists, Steals, etc.) to record events. The score updates automatically from recorded goals.</p>
              </div>
              <div className="flex gap-3 items-start">
                <span className="bg-primary text-primary-foreground rounded-full w-6 h-6 flex items-center justify-center text-sm font-semibold shrink-0">4</span>
                <p className="text-sm"><strong>Enter Time:</strong> When prompted, type the Game Time digits and tap "Submit" (530 means 5:30). In Detailed Mode, some stats also ask for the Opponent Cap #.</p>
              </div>
              <div className="flex gap-3 items-start">
                <span className="bg-primary text-primary-foreground rounded-full w-6 h-6 flex items-center justify-center text-sm font-semibold shrink-0">5</span>
                <p className="text-sm"><strong>Undo Mistakes:</strong> Tap "Undo" at the bottom of the tracking screen to remove the last action. For an earlier entry, open the quarter, tap the trash icon next to it in Game Log, and confirm with "Delete". Stats saved without a game time don't appear in Game Log, so undo those right away.</p>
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
                <p className="text-sm text-muted-foreground">In Detailed Mode: tap "Goals" → Select type (Regular Goal, Ejection Shot Goal (6v5), 5 Meter Shot Goal, Direct Shot Goal) → Enter Game Time → Choose Phase of Play if asked → Select assist player or skip with "No Assist"</p>
              </div>
              <div className="border border-border rounded-lg p-3 print:p-2">
                <div className="font-semibold mb-1">Exclusions</div>
                <p className="text-sm text-muted-foreground">"Earned Exclusion" = drew a foul (good), "Exclusion" = committed a foul (bad). At three major fouls, the player is marked OUT.</p>
              </div>
              <div className="border border-border rounded-lg p-3 print:p-2">
                <div className="font-semibold mb-1">Goalie Stats</div>
                <p className="text-sm text-muted-foreground">Tap a goalie's GK tile for Saves, GA (goals against), 5M Shot Save, 5v6 Save, and more. Use GA on the goalie in the cage to record an opponent goal.</p>
              </div>
              <div className="border border-border rounded-lg p-3 print:p-2">
                <div className="font-semibold mb-1">Goalie Substitutions</div>
                <p className="text-sm text-muted-foreground">Add every goalie to the roster with "Goalie" checked. When another goalie goes in, record saves and goals against on that goalie's tile. If a field player goes into goal, edit that player in Settings under Player Management, check "Goalie", and tap "Save Changes". Uncheck it when they return to the field.</p>
              </div>
              <div className="border border-border rounded-lg p-3 print:p-2">
                <div className="font-semibold mb-1">7v6 Mode</div>
                <p className="text-sm text-muted-foreground">When a field player puts on a goalie cap, turn on the "7v6 Mode" switch on the tracking screen. Select the field player, then select the goalie cap. Use "Change Cap" to switch caps, and turn the switch off when done. Stats tapped on that field player still record to that field player.</p>
              </div>
              <div className="border border-border rounded-lg p-3 print:p-2">
                <div className="font-semibold mb-1">Timeouts</div>
                <p className="text-sm text-muted-foreground">Scroll to Timeouts below the player tiles. Under Your Team or Opponent, tap "Full TO" or ":30 TO", enter Game Time, and tap "Submit".</p>
              </div>
              <div className="border border-border rounded-lg p-3 print:p-2">
                <div className="font-semibold mb-1">Shot Tracking</div>
                <p className="text-sm text-muted-foreground">In Detailed Mode, tap "Missed Shot", choose the type of miss, then choose Post/Bar, Wide, Field Block, or Goalie Block. Use "Show Shot Stats" on the tracking screen for shot summaries.</p>
              </div>
              <div className="border border-border rounded-lg p-3 print:p-2">
                <div className="font-semibold mb-1">Quick Mode</div>
                <p className="text-sm text-muted-foreground">Use the "Stat entry" switch above the player tiles to change between Quick and Detailed. Quick Mode asks for the game clock only on goals, exclusions, and penalties, and saves other stats with one tap. Record assists separately with "Assists".</p>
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
                <li>While online, add your players, create the game, and select it. In <strong>Offline Mode</strong>, tap <strong>"Prepare"</strong> before heading to the pool (ready for up to 24 hours)</li>
                <li>If the roster changes, tap <strong>"Refresh"</strong> in the same area</li>
                <li>Track the prepared game without WiFi or cell service</li>
                <li>Stats sync automatically when you're back online</li>
                <li>The status badge at the top shows "Online" when synced, "Offline" when disconnected, or "Syncing". If it shows "Sync" with a number, tap it to sync manually.</li>
              </ol>
            </section>

            {/* Viewing Stats */}
            <section>
              <h2 className="text-xl font-semibold mb-3 text-primary print:text-lg print:mb-2 border-b border-border pb-1">
                Viewing & Exporting Stats
              </h2>
              <ol className="list-decimal list-inside space-y-1 text-sm">
                <li>Tap the chart icon at the top of the tracking screen, or <strong>"Export"</strong> at the bottom, to open <strong>Team Statistics</strong></li>
                <li>Open <strong>Game Stats</strong> and use <strong>"Select game"</strong> for one game, or <strong>Season Stats</strong> and use <strong>Filter Games</strong> for several games</li>
                <li>All teams: tap <strong>"Export FLUX PDF"</strong>, then <strong>"Generate PDF"</strong> and <strong>"Download PDF"</strong></li>
                <li>College and Community College teams only: tap <strong>"CCCAA Stat Sheet"</strong>, then <strong>"Download CSV"</strong> or <strong>"Download Excel (.xlsx)"</strong> for separate field and goalie stats. For a single game, <strong>"Print filled-in 3C2A sheet"</strong> opens the print dialog, where you can save as PDF</li>
              </ol>
            </section>
          </div>

          {/* Tips */}
          <section className="bg-primary/5 rounded-lg p-4 print:p-3 print:border print:border-primary/20">
            <h2 className="text-lg font-semibold mb-2 text-primary print:text-base">Pro Tips</h2>
            <ul className="list-disc list-inside space-y-1 text-sm">
              <li><strong>Before games:</strong> Add all players, then prepare the game for offline use</li>
              <li><strong>During games:</strong> Have one person dedicated to tracking for accuracy</li>
              <li><strong>After games:</strong> Tap <strong>"Complete Game"</strong> ("Complete" on phones), review the summary and stats, then tap <strong>"Mark as Complete"</strong>. To fix something later, tap <strong>"Reopen Game"</strong></li>
              <li><strong>For goalies:</strong> Add your backup goalie at setup so you can record stats on either goalie's tile</li>
              <li><strong>For assistant coaches:</strong> The team owner can open Settings, go to Team Members, and tap <strong>"Invite Collaborator"</strong></li>
              <li><strong>For inactive players:</strong> In Settings, go to Player Management and use the toggle next to the player to mark them <strong>Inactive</strong>. Their past stats remain</li>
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
