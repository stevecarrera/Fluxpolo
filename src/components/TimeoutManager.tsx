import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Clock, ChevronDown, ChevronUp, X } from "lucide-react";
import { TimeEntryDialog } from "@/components/TimeEntryDialog";
import { calculateRemainingTimeouts } from "@/lib/timeoutRules";
import { DbTimeout } from "@/types/database";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { queueTimeoutEvent, clearPendingTimeout, normalizePendingId } from "@/lib/offline";
import { isOfflinePeriodId, mergeTimeouts } from "@/lib/offlineMerge";
import { getOfflineGameSnapshot, refreshGameEventCacheInBackground } from "@/lib/offlineGameData";
import { useOfflineSync } from "@/hooks/useOfflineSync";

interface TimeoutManagerProps {
  gameId: string;
  periodId: string;
  currentPeriodNumber: number;
  onTimeoutRecorded: () => void;
}

interface TimeoutsWithPeriod extends DbTimeout {
  period_number: number;
  isPending?: boolean;
}

export function TimeoutManager({ gameId, periodId, currentPeriodNumber, onTimeoutRecorded }: TimeoutManagerProps) {
  const [timeouts, setTimeouts] = useState<TimeoutsWithPeriod[]>([]);
  const [timeEntryOpen, setTimeEntryOpen] = useState(false);
  const [pendingTimeout, setPendingTimeout] = useState<{ teamType: 'team' | 'opponent'; type: 'full' | 'thirty_second' } | null>(null);
  const [isExpanded, setIsExpanded] = useState(true);
  const { toast } = useToast();
  const isOnline = useOnlineStatus();

  const loadTimeouts = async () => {
    // Load confirmed timeouts from Supabase
    let confirmedTimeouts: TimeoutsWithPeriod[] | null = null;
    if (navigator.onLine) {
      try {
        const { data, error } = await supabase
          .from("timeouts")
          .select(`
            *,
            periods:period_id (
              period_number
            )
          `)
          .eq("game_id", gameId);

        if (!error && data) {
          confirmedTimeouts = data.map((t: any) => ({
            ...t,
            period_number: t.periods?.period_number ?? currentPeriodNumber
          }));
          // Keep the offline copy current for the next time the connection drops
          refreshGameEventCacheInBackground(gameId);
        }
      } catch (error) {
        console.log('[TimeoutManager] Error loading timeouts, using offline data');
      }
    }

    const snapshot = await getOfflineGameSnapshot(gameId);

    // Offline, or the request failed: use the timeouts saved the last time we were online
    if (confirmedTimeouts === null) {
      confirmedTimeouts = snapshot.syncedTimeouts.map((t: any) => ({
        ...t,
        period_number: t.periods?.period_number ?? currentPeriodNumber
      }));
    }

    // Pending timeouts from the offline queue
    const pendingForThisGame = snapshot.pendingTimeouts.map((t: any) => ({
      id: String(t.id).replace('pending-timeout-', 'pending-'),
      game_id: t.game_id,
      period_id: t.period_id,
      team_type: t.team_type,
      timeout_type: t.timeout_type,
      game_clock_seconds: t.game_clock_seconds,
      created_at: t.created_at,
      period_number: t.periods?.period_number ?? currentPeriodNumber, // Fall back to current period
      isPending: true,
    }));

    // Merge confirmed and pending timeouts without listing the same one twice
    setTimeouts(mergeTimeouts<any, any>(confirmedTimeouts, pendingForThisGame) as TimeoutsWithPeriod[]);
  };

  const { updatePendingCount, registerSyncCallback, unregisterSyncCallback } = useOfflineSync(loadTimeouts);

  // Refresh the list after queued timeouts finish syncing
  useEffect(() => {
    if (!gameId) return;
    const callback = () => { loadTimeouts(); };
    registerSyncCallback(callback);
    return () => unregisterSyncCallback(callback);
  }, [gameId, currentPeriodNumber, registerSyncCallback, unregisterSyncCallback]);

  useEffect(() => {
    if (gameId) {
      loadTimeouts();
    }
  }, [gameId]);

  const teamRemaining = calculateRemainingTimeouts(timeouts, currentPeriodNumber, 'team');
  const oppRemaining = calculateRemainingTimeouts(timeouts, currentPeriodNumber, 'opponent');

  const handleTimeoutClick = (teamType: 'team' | 'opponent', type: 'full' | 'thirty_second') => {
    const remaining = teamType === 'team' ? teamRemaining : oppRemaining;
    const count = type === 'full' ? remaining.fullRemaining : remaining.thirtyRemaining;
    
    if (count <= 0) {
      toast({
        title: "No timeouts remaining",
        description: `${teamType === 'team' ? 'Your team' : 'Opponent'} has no ${type === 'full' ? 'full' : ':30'} timeouts left.`,
        variant: "destructive"
      });
      return;
    }

    setPendingTimeout({ teamType, type });
    setTimeEntryOpen(true);
  };

  const handleTimeSubmit = async (timeInSeconds: number | null) => {
    if (!pendingTimeout) return;

    const gameClockSeconds = timeInSeconds !== null ? timeInSeconds : 0;

    if (isOnline && !isOfflinePeriodId(periodId)) {
      // Online: Insert directly to Supabase
      const { error } = await supabase
        .from("timeouts")
        .insert({
          game_id: gameId,
          period_id: periodId,
          team_type: pendingTimeout.teamType,
          timeout_type: pendingTimeout.type,
          game_clock_seconds: gameClockSeconds
        });

      if (error) {
        // FALLBACK: Queue offline instead of losing the data
        console.warn('[TimeoutManager] Online insert failed, queuing offline:', error);
        await queueTimeoutEvent({
          gameId,
          periodId,
          teamType: pendingTimeout.teamType,
          timeoutType: pendingTimeout.type,
          gameClockSeconds,
        });
        await updatePendingCount();
        loadTimeouts();
        onTimeoutRecorded();
        
        toast({
          title: "Saved Locally",
          description: "Connection issue - will sync when stable",
        });
      } else {
        toast({
          title: "Timeout recorded",
          description: `${pendingTimeout.teamType === 'team' ? 'Team' : 'Opponent'} ${pendingTimeout.type === 'full' ? 'full' : ':30'} timeout recorded`
        });
        loadTimeouts();
        onTimeoutRecorded();
      }
    } else {
      // Offline: Queue for later sync
      await queueTimeoutEvent({
        gameId,
        periodId,
        teamType: pendingTimeout.teamType,
        timeoutType: pendingTimeout.type,
        gameClockSeconds,
      });

      toast({
        title: "Timeout queued",
        description: "Timeout will sync when online",
      });

      await updatePendingCount();
      loadTimeouts();
      onTimeoutRecorded();
    }

    setTimeEntryOpen(false);
    setPendingTimeout(null);
  };

  const getPeriodLabel = (num: number) => {
    if (num <= 4) return `Q${num}`;
    return `OT${num - 4}`;
  };

  const handleDeleteTimeout = async (timeoutId: string) => {
    // Queued (not yet synced) timeouts are removed from the offline queue
    if (timeoutId.startsWith('pending-')) {
      await clearPendingTimeout(normalizePendingId(timeoutId.replace('pending-', '')));
      await updatePendingCount();
      toast({
        title: "Timeout removed",
        description: "Pending timeout has been undone"
      });
      await loadTimeouts();
      onTimeoutRecorded();
      return;
    }

    const { error } = await supabase
      .from("timeouts")
      .delete()
      .eq("id", timeoutId);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to delete timeout",
        variant: "destructive"
      });
    } else {
      toast({
        title: "Timeout removed",
        description: "Timeout has been undone"
      });
      loadTimeouts();
      onTimeoutRecorded();
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <>
      <Card className="rounded-2xl shadow-sm border-gray-200 p-5 bg-white">
        <div className="flex items-center gap-2 mb-4">
          <Clock className="w-5 h-5 text-primary" />
          <h3 className="font-semibold text-lg text-gray-900">Timeouts</h3>
          <span className="text-xs text-muted-foreground ml-auto">
            {getPeriodLabel(currentPeriodNumber)}
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setIsExpanded(!isExpanded)}
            className="ml-2"
          >
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </Button>
        </div>

        {isExpanded && (
          <>
            {/* Your Team */}
            <div className="mb-4 pb-4 border-b">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-700">Your Team</span>
                <div className="flex gap-3 text-sm">
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-primary"></span>
                    <span className="font-semibold">{teamRemaining.fullRemaining}</span> Full
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-primary"></span>
                    <span className="font-semibold">{teamRemaining.thirtyRemaining}</span> :30
                  </span>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleTimeoutClick('team', 'full')}
                  disabled={teamRemaining.fullRemaining <= 0}
                  className="flex-1"
                >
                  Full TO
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleTimeoutClick('team', 'thirty_second')}
                  disabled={teamRemaining.thirtyRemaining <= 0}
                  className="flex-1"
                >
                  :30 TO
                </Button>
              </div>
              
              {/* Team timeout history */}
              {timeouts.filter(t => t.team_type === 'team').length > 0 && (
                <div className="mt-3 space-y-1">
                  {timeouts
                    .filter(t => t.team_type === 'team')
                    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                    .slice(0, 3)
                    .map(timeout => (
                      <div key={timeout.id} className={`flex items-center justify-between text-xs px-2 py-1 rounded ${timeout.isPending ? 'bg-amber-50 border border-amber-200' : 'text-muted-foreground bg-muted/30'}`}>
                        <span>
                          {getPeriodLabel(timeout.period_number)} - {timeout.timeout_type === 'full' ? 'Full' : ':30'} 
                          {timeout.game_clock_seconds > 0 && ` @ ${formatTime(timeout.game_clock_seconds)}`}
                          {timeout.isPending && <span className="ml-2 text-amber-600 font-semibold">PENDING</span>}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDeleteTimeout(timeout.id)}
                          className="h-5 w-5 p-0 hover:bg-destructive/10 hover:text-destructive"
                          disabled={timeout.isPending}
                        >
                          <X className="w-3 h-3" />
                        </Button>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Opponent */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-700">Opponent</span>
                <div className="flex gap-3 text-sm">
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                    <span className="font-semibold">{oppRemaining.fullRemaining}</span> Full
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                    <span className="font-semibold">{oppRemaining.thirtyRemaining}</span> :30
                  </span>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleTimeoutClick('opponent', 'full')}
                  disabled={oppRemaining.fullRemaining <= 0}
                  className="flex-1"
                >
                  Full TO
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleTimeoutClick('opponent', 'thirty_second')}
                  disabled={oppRemaining.thirtyRemaining <= 0}
                  className="flex-1"
                >
                  :30 TO
                </Button>
              </div>
              
              {/* Opponent timeout history */}
              {timeouts.filter(t => t.team_type === 'opponent').length > 0 && (
                <div className="mt-3 space-y-1">
                  {timeouts
                    .filter(t => t.team_type === 'opponent')
                    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                    .slice(0, 3)
                    .map(timeout => (
                      <div key={timeout.id} className={`flex items-center justify-between text-xs px-2 py-1 rounded ${timeout.isPending ? 'bg-amber-50 border border-amber-200' : 'text-muted-foreground bg-muted/30'}`}>
                        <span>
                          {getPeriodLabel(timeout.period_number)} - {timeout.timeout_type === 'full' ? 'Full' : ':30'}
                          {timeout.game_clock_seconds > 0 && ` @ ${formatTime(timeout.game_clock_seconds)}`}
                          {timeout.isPending && <span className="ml-2 text-amber-600 font-semibold">PENDING</span>}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDeleteTimeout(timeout.id)}
                          className="h-5 w-5 p-0 hover:bg-destructive/10 hover:text-destructive"
                          disabled={timeout.isPending}
                        >
                          <X className="w-3 h-3" />
                        </Button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </>
        )}
      </Card>

      <TimeEntryDialog
        open={timeEntryOpen}
        onClose={() => {
          setTimeEntryOpen(false);
          setPendingTimeout(null);
        }}
        onSubmit={handleTimeSubmit}
        playerNumber=""
        playerName={pendingTimeout?.teamType === 'team' ? 'Team' : 'Opponent'}
        periodLabel={getPeriodLabel(currentPeriodNumber)}
        statType={pendingTimeout?.type === 'full' ? 'Full Timeout' : ':30 Timeout'}
      />
    </>
  );
}
