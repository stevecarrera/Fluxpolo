import { useState, useEffect, useRef } from "react";
import { format } from "date-fns";
import { parseLocalDate } from "@/lib/dateUtils";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useTeamAccess } from "@/hooks/useTeamAccess";
import { useOfflineSync } from "@/hooks/useOfflineSync";
import { useSyncContext } from "@/contexts/SyncContext";
import { useOnboarding } from "@/hooks/useOnboarding";
import { queueStatEvent, getPendingStats, getLockedOfflineGame, getCachedGame, getCachedPlayers, generateOfflineId, normalizePendingId } from "@/lib/offline";
import { isOfflinePeriodId, isNetworkError, mergeStatEvents, mergeTimeouts, mergePendingPeriods, computeCumulativePeriodScores } from "@/lib/offlineMerge";
import { getOfflineGameSnapshot, getPendingRowsForGame, loadMergedStatRows, refreshGameEventCacheInBackground } from "@/lib/offlineGameData";
import { isGoalStat, pickMostRecent } from "@/lib/eventLinks";
import { removeLinkedAssist } from "@/lib/removeLinkedAssist";
import { PlayerTile } from "@/components/PlayerTile";
import { PlayerStatPad } from "@/components/PlayerStatPad";
import { QuickModeToggle } from "@/components/QuickModeToggle";
import { useQuickMode } from "@/hooks/useQuickMode";
import { routeStatTap } from "@/lib/quickModeRouting";
import { ShotDetailSummary } from "@/components/ShotDetailSummary";
import { GoalieShotsAgainstSummary } from "@/components/GoalieShotsAgainstSummary";
import { TimeoutManager } from "@/components/TimeoutManager";
import { TimeEntryDialog } from "@/components/TimeEntryDialog";
import { AppLoadingScreen } from "@/components/AppLoadingScreen";
import { SyncStatusBadge } from "@/components/SyncStatusBadge";
import { OfflineReadyButton } from "@/components/OfflineReadyButton";
import { TeamSwitcher } from "@/components/TeamSwitcher";
// ScoreEntryDialog removed - scores now auto-calculated from stat events
import { GameReviewDialog } from "@/components/GameReviewDialog";
import { PeriodSelectorDialog } from "@/components/PeriodSelectorDialog";
import { CapSwitchDialog } from "@/components/CapSwitchDialog";
import { GoalieCapSelectionDialog } from "@/components/GoalieCapSelectionDialog";
import { WelcomeDialog, TeamSetupDialog, PlayerSetupDialog, FeatureTour } from "@/components/Onboarding";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { Undo, Download, Settings as SettingsIcon, TrendingUp, Plus, CheckCircle2, Lock, ChevronRight, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useNavigate, Link } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import type { DbPlayer, DbGame, DbPeriod, DbStatEventWithPlayer, DbStatEvent } from "@/types/database";
import fluxLogo from "@/assets/flux-logo-transparent.png";

interface PeriodScore {
  period_id: string;
  team_score: number;
  opponent_score: number;
  period_number: number;
}

type Player = DbPlayer;
type Game = DbGame;
type Period = DbPeriod;
type StatEvent = DbStatEventWithPlayer;

export default function Index() {
  const { user } = useAuth();
  const { team, loading: teamLoading, refetch: refetchTeam } = useTeamAccess();
  const { registerSyncCallback, unregisterSyncCallback } = useSyncContext();
  const { currentStep, isOnboardingComplete, completeStep, skipOnboarding, markAsComplete, autoCompleteTeamStep, resetOnboarding, state } = useOnboarding();
  const [players, setPlayers] = useState<Player[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [selectedGame, setSelectedGame] = useState<string>("");
  const [periods, setPeriods] = useState<Period[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState<string>("");
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [timestampedEvents, setTimestampedEvents] = useState<any[]>([]);
  // The first load of this screen restores only a game still in progress.
  const initialGameRestoreDone = useRef(false);
  // scoreDialogOpen removed - scores now auto-calculated
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [overtimeConfirmOpen, setOvertimeConfirmOpen] = useState(false);
  const [periodSelectorOpen, setPeriodSelectorOpen] = useState(false);
  const [periodScores, setPeriodScores] = useState<PeriodScore[]>([]);
  const [playerExclusions, setPlayerExclusions] = useState<Record<string, number>>({});
  const [playerEjected, setPlayerEjected] = useState<Record<string, boolean>>({});
  const [opponentExclusions, setOpponentExclusions] = useState<Record<number, { exclusions: number; fiveMeters: number; events: Array<{ stat_type: string; game_clock_seconds: number; period_number: number }> }>>({});
  const [sixOnFiveStats, setSixOnFiveStats] = useState({ attempts: 0, made: 0 });
  const [fiveOnSixStats, setFiveOnSixStats] = useState({ attempts: 0, stops: 0 });
  const [showShotDetails, setShowShotDetails] = useState(false);
  const [statsViewMode, setStatsViewMode] = useState<"game" | "period">("game");
  const [selectedStatsPeriod, setSelectedStatsPeriod] = useState<string>("");
  const [sevenOnSixMode, setSevenOnSixMode] = useState(false);
  const [goalieCapNumber, setGoalieCapNumber] = useState<string>("");
  const [selectedFieldPlayer, setSelectedFieldPlayer] = useState<Player | null>(null);
  const [capSwitchDialogOpen, setCapSwitchDialogOpen] = useState(false);
  const [goalieCapSelectionOpen, setGoalieCapSelectionOpen] = useState(false);
  const [capOverrides, setCapOverrides] = useState<{ player_id: string; original_jersey_number: string; temporary_jersey_number: string }[]>([]);
  const [deleteEventId, setDeleteEventId] = useState<string | null>(null);
  const [deleteEventInfo, setDeleteEventInfo] = useState<{ isPending: boolean; isTimeout: boolean; label: string; time: string } | null>(null);
  const [team5mDialogOpen, setTeam5mDialogOpen] = useState(false);
  const { quickMode, setQuickMode } = useQuickMode();
  // Quick Mode: Team 5M Earned asks only for the game clock (no opponent cap).
  const team5mClockOnly = routeStatTap("earned_five_meter", "team", quickMode).step === "time_only";
  const [team5mTimeSeconds, setTeam5mTimeSeconds] = useState<number | null>(null);
  const { toast } = useToast();
  const navigate = useNavigate();



  // Check if user has team and mark onboarding complete for existing users
  // If user has a team but never started onboarding (hasSeenWelcome is false),
  // they're an existing user - mark complete immediately to prevent flash
  useEffect(() => {
    if (team && !isOnboardingComplete) {
      markAsComplete();
    }
  }, [team, isOnboardingComplete, markAsComplete]);

  // Load initial data when team is available
  useEffect(() => {
    if (team) {
      loadPlayers();
      loadGames();
    }
  }, [team, isOnboardingComplete]);

  // Load periods when game changes
  useEffect(() => {
    if (selectedGame) {
      // Save selected game to localStorage
      localStorage.setItem('selectedGameId', selectedGame);
      
      // Reset shot stats state when game changes
      setShowShotDetails(false);
      setStatsViewMode('game');
      setSelectedStatsPeriod('');
      
      // Restore 7v6 mode state from localStorage
      const saved7v6Mode = localStorage.getItem(`7v6_mode_${selectedGame}`);
      const savedGoalieCap = localStorage.getItem(`goalie_cap_${selectedGame}`);
      const savedFieldPlayerId = localStorage.getItem(`field_player_${selectedGame}`);
      if (saved7v6Mode === 'true' && savedGoalieCap && savedFieldPlayerId) {
        setSevenOnSixMode(true);
        setGoalieCapNumber(savedGoalieCap);
        // Find the field player from players array
        const fieldPlayer = players.find(p => p.id === savedFieldPlayerId);
        if (fieldPlayer) {
          setSelectedFieldPlayer(fieldPlayer);
        }
      } else {
        setSevenOnSixMode(false);
        setGoalieCapNumber('');
        setSelectedFieldPlayer(null);
      }
      
      loadPeriods(selectedGame);
      loadPeriodScores(selectedGame);
      loadExclusionCounts(selectedGame);
      load6v5Stats(selectedGame);
      loadOpponentFoulCounts(selectedGame);
      loadCapOverrides(selectedGame);
    } else {
      // Clear all game-specific state when no game is selected
      setPeriods([]);
      setSelectedPeriod("");
      setPeriodScores([]);
      setPlayerExclusions({});
      setOpponentExclusions({});
      setSixOnFiveStats({ attempts: 0, made: 0 });
      setFiveOnSixStats({ attempts: 0, stops: 0 });
      setTimestampedEvents([]);
      setSevenOnSixMode(false);
      setGoalieCapNumber("");
      setSelectedFieldPlayer(null);
      setShowShotDetails(false);
      setStatsViewMode('game');
      setSelectedStatsPeriod('');
      setCapOverrides([]);
    }
  }, [selectedGame]);

  // Reload events when period changes
  useEffect(() => {
    if (selectedGame && selectedPeriod) {
      // Save selected period to localStorage (per-game)
      localStorage.setItem(`selectedPeriodId_${selectedGame}`, selectedPeriod);
      loadTimestampedEvents(selectedGame, selectedPeriod);
      
      // Sync selectedStatsPeriod with selectedPeriod when period changes
      if (!selectedStatsPeriod || statsViewMode === "period") {
        setSelectedStatsPeriod(selectedPeriod);
      }
    }
  }, [selectedPeriod]);

  // Register sync callback to refresh data after sync
  useEffect(() => {
    const callback = async () => {
      if (selectedGame) {
        let periodId = selectedPeriod;
        // A period started offline now has its real id: reload the period list
        // so the selection follows it.
        if (isOfflinePeriodId(selectedPeriod) || periods.some(p => isOfflinePeriodId(p.id))) {
          await loadPeriods(selectedGame);
          periodId = localStorage.getItem(`selectedPeriodId_${selectedGame}`) || selectedPeriod;
        }
        loadTimestampedEvents(selectedGame, periodId);
        load6v5Stats(selectedGame);
        loadExclusionCounts(selectedGame);
        loadOpponentFoulCounts(selectedGame);
        loadPeriodScores(selectedGame);
      }
    };
    
    registerSyncCallback(callback);
    return () => unregisterSyncCallback(callback);
  }, [selectedGame, selectedPeriod, periods, registerSyncCallback, unregisterSyncCallback]);

  const loadPlayers = async () => {
    if (!team) return;
    
    // Check if offline and has locked game
    if (!navigator.onLine) {
      console.log('[loadPlayers] Offline - loading from cache');
      // Deactivated players never appear on the scoring screen
      const cachedPlayers = (await getCachedPlayers(team.id)).filter((p: any) => p.active !== false);
      
      if (cachedPlayers && cachedPlayers.length > 0) {
        console.log(`[loadPlayers] Loaded ${cachedPlayers.length} players from cache`);
        
        const sorted = cachedPlayers.sort((a: any, b: any) => {
          const aMatch = a.jersey_number.match(/^(\d+)([A-Z]?)$/);
          const bMatch = b.jersey_number.match(/^(\d+)([A-Z]?)$/);
          
          if (!aMatch || !bMatch) return 0;
          
          const aNum = parseInt(aMatch[1]);
          const bNum = parseInt(bMatch[1]);
          
          if (aNum !== bNum) return aNum - bNum;
          
          return aMatch[2].localeCompare(bMatch[2]);
        });
        
        setPlayers(sorted as Player[]);
      } else {
        console.log('[loadPlayers] No cached players found');
        setPlayers([]);
      }
      return;
    }
    
    // Online - fetch from Supabase
    const { data: playersData } = await (supabase.from as any)("players")
      .select("*")
      .eq("team_id", team.id)
      .eq("active", true);
    
    if (playersData) {
      // Sort numerically: numeric part first, then letter suffix
      const sorted = playersData.sort((a: Player, b: Player) => {
        const aMatch = a.jersey_number.match(/^(\d+)([A-Z]?)$/);
        const bMatch = b.jersey_number.match(/^(\d+)([A-Z]?)$/);
        
        if (!aMatch || !bMatch) return 0;
        
        const aNum = parseInt(aMatch[1]);
        const bNum = parseInt(bMatch[1]);
        
        // Sort by number first
        if (aNum !== bNum) return aNum - bNum;
        
        // Then by letter (empty string comes before 'A')
        return aMatch[2].localeCompare(bMatch[2]);
      });
      
      setPlayers(sorted as Player[]);
      
      // Cache players for offline use
      const { cachePlayers, markCachedPlayersInactive } = await import("@/lib/offline");
      await cachePlayers(sorted);
      // Players deactivated since they were last cached must not come back offline
      await markCachedPlayersInactive(team.id, sorted.map((p: Player) => p.id));
    }
  };

  const loadGames = async () => {
    if (!team) return;
    
    // Check if offline and has locked game
    if (!navigator.onLine) {
      console.log('[loadGames] Offline - checking for locked game');
      const lockedGame = await getLockedOfflineGame();
      
      if (lockedGame && lockedGame.teamId === team.id) {
        console.log('[loadGames] Found locked game:', lockedGame.gameName);
        // Load ONLY the cached game
        const cachedGame = await getCachedGame(lockedGame.gameId);
        if (cachedGame) {
          setGames([cachedGame as Game]);
          setSelectedGame(lockedGame.gameId);
          localStorage.setItem('selectedGameId', lockedGame.gameId);
          return;
        }
      }
      
      // No locked game or cache - show nothing
      console.log('[loadGames] No locked game found');
      setGames([]);
      setSelectedGame("");
      return;
    }
    
    // Online - load all games normally
    const { data } = await (supabase.from as any)("games")
      .select("*")
      .eq("team_id", team.id)
      .order("date", { ascending: false });
    if (data) {
      setGames(data as Game[]);
      
      const savedGameId = localStorage.getItem('selectedGameId');
      const savedGame = data.find((g: Game) => g.id === savedGameId);
      // On the first load, restore the saved game only if it is in progress
      // (a completed one leaves a blank slate). Later refreshes keep whatever
      // is saved, including completed games.
      if (savedGameId && savedGame) {
        if (initialGameRestoreDone.current || savedGame.status !== "completed") {
          setSelectedGame(savedGameId);
        }
        initialGameRestoreDone.current = true;
      } else {
        initialGameRestoreDone.current = true;
        // No auto-selection for completed games - let user choose
        setSelectedGame("");
      }
    }
  };


  const loadPeriods = async (gameId: string) => {
    // Try online first
    let onlinePeriods: any[] | null = null;
    if (navigator.onLine) {
      const { data: serverPeriods, error: periodsError } = await (supabase.from as any)("periods")
        .select("*")
        .eq("game_id", gameId)
        .order("period_number");
      if (!periodsError && serverPeriods) onlinePeriods = serverPeriods;
    }

    if (onlinePeriods) {
      {
        // Keep periods that were started offline and are still waiting to sync
        const { cachePeriods, getPendingPeriods } = await import("@/lib/offline");
        const data = mergePendingPeriods(onlinePeriods, await getPendingPeriods(), gameId);
        setPeriods(data as Period[]);
        
        // Cache periods for offline use
        await cachePeriods(gameId, data);
        
        // Auto-create Q1 if no periods exist
        if (data.length === 0) {
          await createNextPeriod(gameId, 0);
          return; // loadPeriods will be called again after creation
        }
        
        // Check localStorage first for user's saved preference (per-game)
        const savedPeriodId = localStorage.getItem(`selectedPeriodId_${gameId}`);
        if (savedPeriodId) {
          const savedPeriod = data.find(p => p.id === savedPeriodId);
          if (savedPeriod) {
            // User had a saved selection for this game - restore it
            setSelectedPeriod(savedPeriod.id);
            console.log(`Restored saved period: Q${savedPeriod.period_number}`);
            return; // Exit early, don't override with "most recent stat" logic
          }
        }
        
        // Check if this is a new game or one in progress
        const { data: statsData } = await (supabase.from as any)("stat_events")
          .select("period_id, created_at")
          .eq("game_id", gameId)
          .order("created_at", { ascending: false })
          .limit(1);
        
        let periodToSelect;
        
        if (!statsData || statsData.length === 0) {
          // Brand new game with no stats - start at Q1
          periodToSelect = data[0]; // First period (Q1)
          console.log("New game detected - starting at Q1");
        } else {
          // Game in progress - select the period of the most recent stat
          const mostRecentStatPeriod = statsData[0].period_id;
          periodToSelect = data.find(p => p.id === mostRecentStatPeriod) || data[data.length - 1];
          console.log("Resuming game at period with most recent activity");
        }
        
        setSelectedPeriod(periodToSelect.id);
        localStorage.setItem(`selectedPeriodId_${gameId}`, periodToSelect.id);
      }
    } else {
      // Offline (or the request failed) - load from cache
      console.log('[loadPeriods] Offline - loading from cache');
      const { getCachedPeriods } = await import("@/lib/offline");
      const cachedPeriods = await getCachedPeriods(gameId);
      
      if (cachedPeriods && cachedPeriods.length > 0) {
        console.log(`[loadPeriods] Loaded ${cachedPeriods.length} periods from cache`);
        setPeriods(cachedPeriods as Period[]);
        
        // Check localStorage for saved period selection (per-game)
        const savedPeriodId = localStorage.getItem(`selectedPeriodId_${gameId}`);
        if (savedPeriodId) {
          const savedPeriod = cachedPeriods.find(p => p.id === savedPeriodId);
          if (savedPeriod) {
            setSelectedPeriod(savedPeriod.id);
            console.log(`Restored saved period from cache: Q${savedPeriod.period_number}`);
            return;
          }
        }
        
        // Default to first period (Q1)
        setSelectedPeriod(cachedPeriods[0].id);
        localStorage.setItem(`selectedPeriodId_${gameId}`, cachedPeriods[0].id);
      } else {
        console.log('[loadPeriods] No cached periods found - cannot operate offline');
        setPeriods([]);
      }
    }
  };

  const loadTimestampedEvents = async (gameId: string, periodId: string | null) => {
    if (!gameId || !periodId) {
      setTimestampedEvents([]);
      return;
    }

    const LOG_STAT_TYPES = [
      "goal",
      "ejection_shot_made",
      "five_meter_taken_made",
      "direct_shot_made",
      "direct_shot_miss",
      "ejection_shot_miss",
      "shot_miss",
      "five_meter_taken_miss",
      "goal_against",
      "earned_exclusion",
      "major_foul_against",
      "earned_five_meter",
      "five_meter_against",
      "five_meter_goal_against",
      "five_on_six_goal_against",
      "goalie_ex_five_meter",
      "double_exclusion",
      "misconduct",
      "brutality"
    ];

    let statData: any[] | null = null;
    let timeoutData: any[] | null = null;

    if (navigator.onLine) {
      try {
        // Load ALL events from the game to calculate cumulative scores
        const { data, error } = await (supabase.from as any)("stat_events")
          .select(`
            id,
            stat_type,
            game_clock_seconds,
            created_at,
            value,
            period_id,
            periods:period_id (
              period_number
            ),
            players:player_id (
              jersey_number,
              last_name,
              first_name
            )
          `)
          .eq("game_id", gameId)
          .gt("game_clock_seconds", 0)
          .in("stat_type", LOG_STAT_TYPES)
          .order("game_clock_seconds", { ascending: false });
        if (!error && data) statData = data;
      } catch (error) {
        console.log('[loadTimestampedEvents] Error loading events, using offline data');
      }

      try {
        const { data, error } = await (supabase.from as any)("timeouts")
          .select(`
            id,
            team_type,
            timeout_type,
            game_clock_seconds,
            created_at,
            period_id,
            periods:period_id (
              period_number
            )
          `)
          .eq("game_id", gameId)
          .gt("game_clock_seconds", 0);
        if (!error && data) timeoutData = data;
      } catch (error) {
        console.log('[loadTimestampedEvents] Error loading timeouts, using offline data');
      }
    }

    // Queued (unsynced) events, plus the offline copy of the synced ones
    const snapshot = await getOfflineGameSnapshot(gameId);
    const playerById = new Map<string, any>(players.map(p => [p.id, p]));
    const playerRef = (playerId: string) => {
      const player = playerById.get(playerId);
      return player
        ? { jersey_number: player.jersey_number, last_name: player.last_name, first_name: player.first_name }
        : null;
    };

    if (statData === null) {
      // Offline, or the request failed: use the events saved the last time we were online
      const cachedPlayers = await getCachedPlayers();
      cachedPlayers.forEach((p: any) => { if (!playerById.has(p.id)) playerById.set(p.id, p); });
      statData = snapshot.syncedEvents
        .filter((e: any) => e.game_clock_seconds > 0 && LOG_STAT_TYPES.includes(e.stat_type) && e.periods)
        .map((e: any) => ({
          ...e,
          players: playerRef(e.player_id) || { jersey_number: "?", last_name: null, first_name: null },
        }))
        .sort((a: any, b: any) => b.game_clock_seconds - a.game_clock_seconds);
    } else {
      // Keep the offline copy current for the next time the connection drops
      refreshGameEventCacheInBackground(gameId);
    }

    if (timeoutData === null) {
      timeoutData = snapshot.syncedTimeouts.filter((t: any) => t.game_clock_seconds > 0 && t.periods);
    }

    // Convert pending stats to event format
    const pendingEvents = snapshot.pendingEvents
      .filter((e: any) => e.game_clock_seconds > 0 && e.stat_type !== 'assist')
      .map((e: any) => {
        const statePeriod = periods.find(p => p.id === e.period_id);
        return {
          ...e,
          periods: e.periods || (statePeriod ? { period_number: statePeriod.period_number } : null),
          players: playerRef(e.player_id),
        };
      })
      .filter((e: any) => e.players && e.periods); // Only include if we have player and period data

    // Convert pending timeouts to event format
    const pendingTimeoutEvents = snapshot.pendingTimeouts
      .filter((t: any) => t.game_clock_seconds > 0)
      .map((t: any) => {
        const statePeriod = periods.find(p => p.id === t.period_id);
        return {
          ...t,
          stat_type: 'timeout',
          isTimeout: true,
          periods: t.periods || (statePeriod ? { period_number: statePeriod.period_number } : null),
        };
      })
      .filter((t: any) => t.periods); // Only include if we have period data

    // Synced first, then queued events that are not already among them
    const allEvents: any[] = [
      ...mergeStatEvents<any, any>(statData, pendingEvents),
      ...mergeTimeouts<any, any>(
        timeoutData.map((timeout: any) => ({
          ...timeout,
          stat_type: 'timeout',
          isTimeout: true
        })),
        pendingTimeoutEvents
      ),
    ];

    if (allEvents.length > 0) {
      setTimestampedEvents(allEvents);
    } else {
      setTimestampedEvents([]);
    }
  };

  const calculateEventScores = (events: any[]) => {
    const chronological = [...events].sort((a: any, b: any) => {
      const periodDiff = a.periods.period_number - b.periods.period_number;
      if (periodDiff !== 0) return periodDiff;
      return b.game_clock_seconds - a.game_clock_seconds;
    });
    
    let teamScore = 0;
    let oppScore = 0;
    
    return chronological.map((event: any) => {
      if (event.stat_type === 'goal' || 
          event.stat_type === 'ejection_shot_made' || 
          event.stat_type === 'five_meter_taken_made' ||
          event.stat_type === 'direct_shot_made') {
        teamScore++;
      } else if (event.stat_type === 'goal_against' || 
                 event.stat_type === 'five_meter_goal_against' ||
                 event.stat_type === 'five_on_six_goal_against') {
        oppScore++;
      }
      
      return {
        ...event,
        scoreAfter: `${teamScore}-${oppScore}`
      };
    }).reverse();
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const formatPlayerName = (player?: {
    jersey_number?: string | number | null;
    first_name?: string | null;
    last_name?: string | null;
  }) => {
    const jersey = player?.jersey_number ?? "";
    const name = [player?.first_name, player?.last_name]
      .filter((n): n is string => !!n)
      .join(" ");
    return name ? `#${jersey} ${name}` : `#${jersey}`;
  };

  const getStatLabel = (type: string, value?: any) => {
    // Handle team-earned 5M
    if (type === 'earned_five_meter' && value?.team_earned) {
      const oppCap = value?.opponent_cap_number;
      return oppCap ? `Team 5M Drawn (vs #${oppCap})` : 'Team 5M Drawn';
    }

    // Handle double exclusion with opponent cap number
    if (type === 'double_exclusion') {
      const oppCap = value?.opponent_cap_number;
      return oppCap ? `Double Exclusion (vs #${oppCap})` : 'Double Exclusion';
    }

    const labels: Record<string, string> = {
      goal: "Goal",
      ejection_shot_made: "6v5 Goal",
      five_meter_taken_made: "5M Goal",
      direct_shot_made: "Direct Shot Goal",
      earned_exclusion: "Exclusion Drawn",
      earned_five_meter: "5M Drawn",
      five_meter_against: "5M Against",
      major_foul_against: "Exclusion",
      goalie_ex_five_meter: "Ex/5M",
      goal_against: "Goal Against",
      five_meter_goal_against: "5M Goal Against",
      five_on_six_goal_against: "5v6 Goal Against",
      five_on_six_kill: "5v6 Kill",
      misconduct: "Misconduct",
      brutality: "Brutality",
      timeout: "Timeout",
    };
    return labels[type] || type;
  };

  // True when periodScores were computed locally and already contain queued goals
  const periodScoresIncludePendingRef = useRef(false);

  const loadPeriodScores = async (gameId: string) => {
    let data: any = null;
    
    // Try online first
    if (navigator.onLine) {
      try {
        const result = await (supabase.from as any)("vw_period_scores_calculated")
          .select("*")
          .eq("game_id", gameId)
          .order("period_number");
        if (!result.error) data = result.data;
      } catch (error) {
        console.log('[loadPeriodScores] Using offline calculation');
      }
    }
    
    // No online data: add up the saved synced events plus the queued ones,
    // so goals recorded before the connection dropped still count.
    if (!data || data.length === 0) {
      const snapshot = await getOfflineGameSnapshot(gameId);
      periodScoresIncludePendingRef.current = true;
      setPeriodScores(computeCumulativePeriodScores(snapshot.periods, snapshot.events));
      return;
    }
    
    periodScoresIncludePendingRef.current = false;

    // Use online data
    if (data) {
      const scores = data.map((item: any) => ({
        period_id: item.period_id,
        team_score: item.team_score,
        opponent_score: item.opponent_score,
        period_number: item.period_number,
      }));
      setPeriodScores(scores);
    }
  };

  const loadExclusionCounts = async (gameId: string) => {
    const counts: Record<string, number> = {};
    const ejected: Record<string, boolean> = {};
    
    // Live rows when online, otherwise the saved copy; queued events are added either way
    const events = await loadMergedStatRows({
      gameId,
      select: "id, player_id, stat_type, value",
      statTypes: ["major_foul_against", "five_meter_against", "goalie_ex_five_meter", "double_exclusion", "misconduct", "brutality"],
    });

    events.forEach((event: any) => {
      // Brutality is a match ejection — force foul-out immediately
      const increment = event.stat_type === "brutality" ? 3 : 1;
      counts[event.player_id] = (counts[event.player_id] || 0) + increment;
      if (event.stat_type === "brutality") ejected[event.player_id] = true;
    });
    
    setPlayerExclusions(counts);
    setPlayerEjected(ejected);
  };

  const loadOpponentFoulCounts = async (gameId: string) => {
    const counts: Record<number, { exclusions: number; fiveMeters: number; events: Array<{ stat_type: string; game_clock_seconds: number; period_number: number }> }> = {};
    
    // Live rows when online, otherwise the saved copy; queued events are added either way
    const events = await loadMergedStatRows({
      gameId,
      select: "id, stat_type, value, game_clock_seconds, period_id, periods:period_id(period_number)",
      statTypes: [
        "earned_exclusion",
        "earned_five_meter",
        "major_foul_against",
        "five_meter_against",
        "goalie_ex_five_meter",
        "double_exclusion"
      ],
    });

    events.forEach((event: any) => {
      if (!event.value?.opponent_cap_number) return;
      const capNum = event.value.opponent_cap_number;

      if (!counts[capNum]) {
        counts[capNum] = { exclusions: 0, fiveMeters: 0, events: [] };
      }

      const periodNumber =
        event.periods?.period_number ||
        periods.find(p => p.id === event.period_id)?.period_number ||
        1;
      counts[capNum].events.push({
        stat_type: event.stat_type,
        game_clock_seconds: event.game_clock_seconds || 0,
        period_number: periodNumber
      });

      // Categorize by exclusion vs 5M
      if (event.stat_type === "earned_exclusion" ||
          event.stat_type === "major_foul_against" ||
          event.stat_type === "goalie_ex_five_meter" ||
          event.stat_type === "double_exclusion") {
        counts[capNum].exclusions++;
      } else if (event.stat_type === "earned_five_meter" ||
                 event.stat_type === "five_meter_against") {
        counts[capNum].fiveMeters++;
      }
    });
    
    setOpponentExclusions(counts);
  };

  const loadCapOverrides = async (gameId: string) => {
    try {
      const { data, error } = await supabase
        .from('game_cap_overrides')
        .select('player_id, original_jersey_number, temporary_jersey_number')
        .eq('game_id', gameId);
      
      if (error) {
        console.error('[loadCapOverrides] Error:', error);
        return;
      }
      
      setCapOverrides(data || []);
    } catch (error) {
      console.error('[loadCapOverrides] Error:', error);
    }
  };

  const load6v5Stats = async (gameId: string) => {
    // Live rows when online, otherwise the saved copy; queued events are added either way
    const allEvents = await loadMergedStatRows({
      gameId,
      select: "id, stat_type, value",
      statTypes: [
        "ejection_shot_made",
        "ejection_shot_miss",
        "earned_exclusion",
        "major_foul_against",
        "five_on_six_goal_against",
        "five_on_six_shot_miss",
        "five_on_six_field_block",
        "five_on_six_steal",
        "five_on_six_save",
        "five_on_six_kill",
        "misconduct",
        "brutality"
      ],
    });
    
    // 6 on 5 offense - self-healing attempt count
    const earnedExclusions = allEvents.filter((e: any) => 
      e.stat_type === "earned_exclusion"
    ).length;
    
    const ejectionShotsMade = allEvents.filter((e: any) => 
      e.stat_type === "ejection_shot_made"
    ).length;
    
    const ejectionShotsMiss = allEvents.filter((e: any) => 
      e.stat_type === "ejection_shot_miss"
    ).length;
    
    // Attempts = max of exclusions drawn OR shots taken (prevents impossible stats)
    const sixOnFiveAttempts = Math.max(
      earnedExclusions,
      ejectionShotsMade + ejectionShotsMiss
    );
    
    const sixOnFiveMade = ejectionShotsMade;
    
    // 5 on 6 defense - self-healing attempt count
    const majorFoulsAgainst = allEvents.filter((e: any) => 
      e.stat_type === "major_foul_against" ||
      e.stat_type === "misconduct" ||
      e.stat_type === "brutality"
    ).length;
    
    // All 5v6 defensive outcomes
    const fiveOnSixOutcomes = allEvents.filter((e: any) => 
      e.stat_type === "five_on_six_shot_miss" ||
      e.stat_type === "five_on_six_field_block" ||
      e.stat_type === "five_on_six_steal" ||
      e.stat_type === "five_on_six_save" ||
      e.stat_type === "five_on_six_kill" ||
      e.stat_type === "five_on_six_goal_against" ||
      (e.stat_type === "shot_miss" && e.value?.miss_type === "five_on_six")
    ).length;
    
    // Attempts = max of fouls against OR outcomes recorded (prevents impossible stats)
    const fiveOnSixAttempts = Math.max(
      majorFoulsAgainst,
      fiveOnSixOutcomes
    );
    
    // 5 on 6 stops - all defensive successes (excluding goal against)
    const fiveOnSixStops = allEvents.filter((e: any) => 
      e.stat_type === "five_on_six_shot_miss" ||
      e.stat_type === "five_on_six_field_block" ||
      e.stat_type === "five_on_six_steal" ||
      e.stat_type === "five_on_six_save" ||
      e.stat_type === "five_on_six_kill" ||
      (e.stat_type === "shot_miss" && e.value?.miss_type === "five_on_six")
    ).length;
    
    setSixOnFiveStats({ attempts: sixOnFiveAttempts, made: sixOnFiveMade });
    setFiveOnSixStats({ attempts: fiveOnSixAttempts, stops: fiveOnSixStops });
  };

  // Initialize offline sync with callback to reload data after sync
  const { isOnline, updatePendingCount } = useOfflineSync(() => {
    // Reload all game data after sync completes
    if (selectedGame && selectedPeriod) {
      loadTimestampedEvents(selectedGame, selectedPeriod);
      loadPeriodScores(selectedGame);
      loadExclusionCounts(selectedGame);
      load6v5Stats(selectedGame);
      loadOpponentFoulCounts(selectedGame);
    }
  });

  const handlePlayerClick = (player: Player) => {
    // Check if player is fouled out
    const exclusions = playerExclusions[player.id] || 0;
    if (exclusions >= 3) {
      toast({
        title: "Player Fouled Out",
        description: `#${player.jersey_number} has 3 exclusions and cannot play`,
        variant: "destructive",
      });
      return;
    }
    
    // Check if this is the field player wearing the goalie cap in 7v6 mode
    if (sevenOnSixMode && selectedFieldPlayer && player.id === selectedFieldPlayer.id) {
      // This field player is acting as goalie - open their stat pad normally
      // Stats will be recorded to this field player, not the original goalie
      setSelectedPlayer(player);
      return;
    }
    
    setSelectedPlayer(player);
  };

  const handle7v6Toggle = (checked: boolean) => {
    if (checked) {
      // Step 1: Open field player selection dialog
      setCapSwitchDialogOpen(true);
    } else {
      // Turning OFF - clear everything
      setSevenOnSixMode(false);
      setGoalieCapNumber("");
      setSelectedFieldPlayer(null);
      if (selectedGame) {
        localStorage.removeItem(`7v6_mode_${selectedGame}`);
        localStorage.removeItem(`goalie_cap_${selectedGame}`);
        localStorage.removeItem(`field_player_${selectedGame}`);
      }
    }
  };

  const handleFieldPlayerSelect = (capNumber: string) => {
    // Find the field player by jersey number
    const fieldPlayer = players.find(p => p.jersey_number === capNumber);
    if (fieldPlayer) {
      setSelectedFieldPlayer(fieldPlayer);
      setCapSwitchDialogOpen(false);
      // Step 2: Open goalie cap selection dialog
      setGoalieCapSelectionOpen(true);
    }
  };

  const handleGoalieCapSelect = (goalie: Player) => {
    setGoalieCapNumber(goalie.jersey_number);
    setSevenOnSixMode(true);
    
    if (selectedGame && selectedFieldPlayer) {
      localStorage.setItem(`7v6_mode_${selectedGame}`, 'true');
      localStorage.setItem(`goalie_cap_${selectedGame}`, goalie.jersey_number);
      localStorage.setItem(`field_player_${selectedGame}`, selectedFieldPlayer.id);
    }
    
    toast({
      title: "7v6 Mode Active",
      description: `${formatPlayerName(selectedFieldPlayer)} is wearing cap #${goalie.jersey_number}`,
    });
  };

  const handleStatSubmit = async (
    statType: string,
    timeInSeconds?: number | null,
    opponentCapNumber?: number | null,
    additionalValue?: any
  ) => {
    if (!selectedPlayer || !selectedGame || !selectedPeriod) return;

    // The pad closes itself as soon as a stat is logged. In Quick Mode the coach
    // may already have opened the next player while this save finishes, so the
    // late close is skipped there; Detailed Mode keeps its existing behavior.
    const closePadAfterSave = () => {
      if (!quickMode) setSelectedPlayer(null);
    };

    // Check if game is completed
    const currentGame = games.find(g => g.id === selectedGame);
    if (currentGame?.status === "completed") {
      toast({
        title: "Game Completed",
        description: "Cannot edit stats for completed games",
        variant: "destructive",
      });
      return;
    }

    // Extract assist player ID if present
    const assistPlayerId = additionalValue?.assist_player_id;
    const valueDataForGoal = { ...additionalValue };
    delete valueDataForGoal.assist_player_id;

    // Merge opponentCapNumber and additionalValue into the value field
    let valueData = null;
    if (opponentCapNumber || Object.keys(valueDataForGoal).length > 0) {
      valueData = {
        ...(opponentCapNumber ? { opponent_cap_number: opponentCapNumber } : {}),
        ...valueDataForGoal,
      };
    }

    const newEvent: Partial<DbStatEvent> = {
      game_id: selectedGame,
      period_id: selectedPeriod,
      player_id: selectedPlayer.id,
      stat_type: statType,
      game_clock_seconds: timeInSeconds !== undefined && timeInSeconds !== null ? timeInSeconds : 0,
      value: valueData,
    };

    // Check if online - if offline, queue the event
    if (!isOnline || isOfflinePeriodId(selectedPeriod)) {
      await queueStatEvent({
        gameId: selectedGame,
        periodId: selectedPeriod,
        playerId: selectedPlayer.id,
        statType: statType,
        gameClockSeconds: timeInSeconds !== undefined && timeInSeconds !== null ? timeInSeconds : 0,
        value: valueData,
      });

      // If there's an assist player, queue the assist as well
      const GOAL_TYPES = ["goal", "ejection_shot_made", "five_meter_taken_made", "direct_shot_made"];
      if (assistPlayerId && GOAL_TYPES.includes(statType)) {
        await queueStatEvent({
          gameId: selectedGame,
          periodId: selectedPeriod,
          playerId: assistPlayerId,
          statType: "assist",
          gameClockSeconds: timeInSeconds !== undefined && timeInSeconds !== null ? timeInSeconds : 0,
          value: { goal_player_id: selectedPlayer.id },
        });
      }

      await updatePendingCount();

      // Reload game data to keep UI consistent
      await loadTimestampedEvents(selectedGame, selectedPeriod);
      await loadPeriodScores(selectedGame);
      await loadExclusionCounts(selectedGame);
      await load6v5Stats(selectedGame);
      await loadOpponentFoulCounts(selectedGame);

      const assistPlayer = assistPlayerId ? players.find(p => p.id === assistPlayerId) : null;
      const description = assistPlayer 
        ? `Goal for #${selectedPlayer.jersey_number}, assist by #${assistPlayer.jersey_number} (offline)`
        : `${statType.replace(/_/g, " ")} for #${selectedPlayer.jersey_number} (offline)`;

      toast({
        title: "Recorded Offline",
        description: `${description} - Will sync when online`,
      });

      closePadAfterSave();
      return;
    }

    // Online - insert directly to Supabase
    const { error } = await (supabase.from as any)("stat_events").insert(newEvent);

    if (error) {
      // FALLBACK: Queue offline instead of losing the data
      console.warn('[recordStat] Online insert failed, queuing offline:', error);
      await queueStatEvent({
        gameId: selectedGame,
        periodId: selectedPeriod,
        playerId: selectedPlayer.id,
        statType: statType,
        gameClockSeconds: timeInSeconds !== undefined && timeInSeconds !== null ? timeInSeconds : 0,
        value: valueData,
      });

      // If there's an assist player, queue the assist as well
      const GOAL_TYPES_FALLBACK = ["goal", "ejection_shot_made", "five_meter_taken_made", "direct_shot_made"];
      if (assistPlayerId && GOAL_TYPES_FALLBACK.includes(statType)) {
        await queueStatEvent({
          gameId: selectedGame,
          periodId: selectedPeriod,
          playerId: assistPlayerId,
          statType: "assist",
          gameClockSeconds: timeInSeconds !== undefined && timeInSeconds !== null ? timeInSeconds : 0,
          value: { goal_player_id: selectedPlayer.id },
        });
      }

      await updatePendingCount();
      await loadTimestampedEvents(selectedGame, selectedPeriod);
      await loadPeriodScores(selectedGame);
      await loadExclusionCounts(selectedGame);
      await load6v5Stats(selectedGame);
      await loadOpponentFoulCounts(selectedGame);

      toast({
        title: "Saved Locally",
        description: "Connection issue - will sync when stable",
      });
      closePadAfterSave();
      return;
    }

    // If there's an assist player, record the assist for any goal type
    const GOAL_TYPES = ["goal", "ejection_shot_made", "five_meter_taken_made", "direct_shot_made"];
    if (assistPlayerId && GOAL_TYPES.includes(statType)) {
      const assistEvent: Partial<DbStatEvent> = {
        game_id: selectedGame,
        period_id: selectedPeriod,
        player_id: assistPlayerId,
        stat_type: "assist",
        game_clock_seconds: timeInSeconds !== undefined && timeInSeconds !== null ? timeInSeconds : 0,
        value: { goal_player_id: selectedPlayer.id },
      };

      await (supabase.from as any)("stat_events").insert(assistEvent);
    }

    const assistPlayer = assistPlayerId ? players.find(p => p.id === assistPlayerId) : null;
    const opponentCapInfo = valueData?.opponent_cap_number ? ` (opponent #${valueData.opponent_cap_number})` : "";
    const description = assistPlayer 
      ? `Goal for #${selectedPlayer.jersey_number}, assist by #${assistPlayer.jersey_number}`
      : `${statType.replace(/_/g, " ")} for #${selectedPlayer.jersey_number}${opponentCapInfo}`;

    toast({
      title: "Stat Recorded",
      description,
    });
    
    await loadTimestampedEvents(selectedGame, selectedPeriod);
    await loadPeriodScores(selectedGame); // Reload scores after stat entry
    await loadExclusionCounts(selectedGame);
    await load6v5Stats(selectedGame);
    await loadOpponentFoulCounts(selectedGame);
    closePadAfterSave();
  };

  const handle5v6Kill = async () => {
    if (!selectedGame || !selectedPeriod) {
      toast({
        title: "Selection Required",
        description: "Please select a game and period first",
        variant: "destructive",
      });
      return;
    }

    // Check if game is completed
    const currentGame = games.find(g => g.id === selectedGame);
    if (currentGame?.status === "completed") {
      toast({
        title: "Game Completed",
        description: "Cannot edit stats for completed games",
        variant: "destructive",
      });
      return;
    }

    // Get first active player as placeholder (team stat doesn't need specific player)
    const firstPlayer = players.find(p => p.active);
    if (!firstPlayer) {
      toast({
        title: "No Players",
        description: "Add players to record team stats",
        variant: "destructive",
      });
      return;
    }

    const newEvent: Partial<DbStatEvent> = {
      game_id: selectedGame,
      period_id: selectedPeriod,
      player_id: firstPlayer.id,
      stat_type: "five_on_six_kill",
      game_clock_seconds: 0,
      value: { team_stat: true },
    };

    // Check if offline - queue event instead of direct insert
    if (!isOnline || isOfflinePeriodId(selectedPeriod)) {
      await queueStatEvent({
        gameId: selectedGame,
        periodId: selectedPeriod,
        playerId: firstPlayer.id,
        statType: "five_on_six_kill",
        gameClockSeconds: 0,
        value: { team_stat: true },
      });
      
      await updatePendingCount();
      
      // Reload to show in 5v6 stats immediately
      loadTimestampedEvents(selectedGame, selectedPeriod);
      loadPeriodScores(selectedGame);
      load6v5Stats(selectedGame);
      
      toast({
        title: "Recorded Offline",
        description: "5v6 kill recorded - Will sync when online",
      });
      return;
    }

    const { error } = await (supabase.from as any)("stat_events").insert(newEvent);

    if (error) {
      // FALLBACK: Queue offline instead of losing the data
      console.warn('[handle5v6Kill] Online insert failed, queuing offline:', error);
      await queueStatEvent({
        gameId: selectedGame,
        periodId: selectedPeriod,
        playerId: firstPlayer.id,
        statType: "five_on_six_kill",
        gameClockSeconds: 0,
        value: { team_stat: true },
      });
      await updatePendingCount();
      loadTimestampedEvents(selectedGame, selectedPeriod);
      loadPeriodScores(selectedGame);
      load6v5Stats(selectedGame);
      
      toast({
        title: "Saved Locally",
        description: "Connection issue - will sync when stable",
      });
    } else {
      toast({
        title: "5v6 Kill Recorded",
        description: "Defensive stop added to stats",
      });
      loadTimestampedEvents(selectedGame, selectedPeriod);
      load6v5Stats(selectedGame);
    }
  };

  const handleTeam5mTimeSubmit = (timeInSeconds: number, opponentCapNumber?: number | null) => {
    // Time is submitted, now we need to record the event with opponent cap
    if (!selectedGame || !selectedPeriod) return;
    // Detailed Mode still requires the opponent cap; Quick Mode logs without it.
    if (!team5mClockOnly && !opponentCapNumber) return;

    const firstPlayer = players.find(p => p.active);
    if (!firstPlayer) return;

    const valueData = {
      ...(opponentCapNumber ? { opponent_cap_number: opponentCapNumber } : {}),
      team_earned: true,
    };
    const team5mLabel = opponentCapNumber ? `Team 5M Drawn (vs #${opponentCapNumber})` : "Team 5M Drawn";

    const recordTeam5m = async () => {
      const newEvent: Partial<DbStatEvent> = {
        game_id: selectedGame,
        period_id: selectedPeriod,
        player_id: firstPlayer.id,
        stat_type: "earned_five_meter",
        game_clock_seconds: timeInSeconds,
        value: valueData,
      };

      if (!isOnline || isOfflinePeriodId(selectedPeriod)) {
        await queueStatEvent({
          gameId: selectedGame,
          periodId: selectedPeriod,
          playerId: firstPlayer.id,
          statType: "earned_five_meter",
          gameClockSeconds: timeInSeconds,
          value: valueData,
        });
        await updatePendingCount();
        await loadTimestampedEvents(selectedGame, selectedPeriod);
        await loadPeriodScores(selectedGame);
        await loadOpponentFoulCounts(selectedGame);

        toast({
          title: "Recorded Offline",
          description: `${team5mLabel} - Will sync when online`,
        });
        return;
      }

      const { error } = await (supabase.from as any)("stat_events").insert(newEvent);

      if (error) {
        console.warn('[handleTeam5m] Online insert failed, queuing offline:', error);
        await queueStatEvent({
          gameId: selectedGame,
          periodId: selectedPeriod,
          playerId: firstPlayer.id,
          statType: "earned_five_meter",
          gameClockSeconds: timeInSeconds,
          value: valueData,
        });
        await updatePendingCount();
        await loadTimestampedEvents(selectedGame, selectedPeriod);
        await loadPeriodScores(selectedGame);
        await loadOpponentFoulCounts(selectedGame);

        toast({
          title: "Saved Locally",
          description: "Connection issue - will sync when stable",
        });
      } else {
        toast({
          title: "Team 5M Recorded",
          description: team5mLabel,
        });
        await loadTimestampedEvents(selectedGame, selectedPeriod);
        await loadPeriodScores(selectedGame);
        await loadOpponentFoulCounts(selectedGame);
      }
    };

    recordTeam5m();
  };

  const handleUndo = async () => {
    if (!selectedGame) return;

    // Check if game is completed
    const currentGame = games.find(g => g.id === selectedGame);
    if (currentGame?.status === "completed") {
      toast({
        title: "Game Completed",
        description: "Cannot undo stats for completed games",
        variant: "destructive",
      });
      return;
    }

    const { getPendingStats, clearPendingStat, getPendingTimeouts, clearPendingTimeout } = await import("@/lib/offline");
    const pendingStats = await getPendingStats();
    const pendingTimeouts = await getPendingTimeouts();

    type UndoAction = {
      kind: "queuedStat" | "queuedTimeout" | "syncedStat" | "syncedTimeout";
      time: number;
      row: any;
    };

    // Latest queued stat and queued timeout for this game
    const latestQueuedStat = pendingStats
      .filter((ps: any) => ps.gameId === selectedGame)
      .sort((a: any, b: any) => b.timestamp - a.timestamp)[0];
    const latestQueuedTimeout = pendingTimeouts
      .filter((pt: any) => pt.gameId === selectedGame)
      .sort((a: any, b: any) => b.timestamp - a.timestamp)[0];

    const candidates: Array<UndoAction | null> = [
      latestQueuedStat ? { kind: "queuedStat", time: latestQueuedStat.timestamp, row: latestQueuedStat } : null,
      latestQueuedTimeout ? { kind: "queuedTimeout", time: latestQueuedTimeout.timestamp, row: latestQueuedTimeout } : null,
    ];

    // Latest synced stat and synced timeout (only reachable online)
    if (isOnline) {
      const [{ data: lastEvent }, { data: lastTimeout }] = await Promise.all([
        (supabase.from as any)("stat_events")
          .select("*")
          .eq("game_id", selectedGame)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        (supabase.from as any)("timeouts")
          .select("*")
          .eq("game_id", selectedGame)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      if (lastEvent) {
        candidates.push({ kind: "syncedStat", time: new Date(lastEvent.created_at).getTime(), row: lastEvent });
      }
      if (lastTimeout) {
        candidates.push({ kind: "syncedTimeout", time: new Date(lastTimeout.created_at).getTime(), row: lastTimeout });
      }
    }

    // Undo whichever action was truly recorded last
    const target = pickMostRecent(candidates);

    if (!target) {
      toast({
        title: "No Events to Undo",
        description: isOnline ? "No events found in this game" : "No pending offline events found",
        variant: "destructive",
      });
      return;
    }

    const isQueued = target.kind === "queuedStat" || target.kind === "queuedTimeout";

    if (target.kind === "queuedTimeout") {
      await clearPendingTimeout(target.row.id);
    } else if (target.kind === "queuedStat") {
      await clearPendingStat(target.row.id);
      // Undoing a goal also removes its assist (an undone assist does not cascade)
      if (isGoalStat(target.row.statType)) {
        await removeLinkedAssist(
          selectedGame,
          {
            source: "queued",
            id: target.row.id,
            player_id: target.row.playerId,
            period_id: target.row.periodId,
            game_clock_seconds: target.row.gameClockSeconds,
            created_at: target.row.timestamp,
          },
          { online: isOnline }
        );
      }
    } else {
      const table = target.kind === "syncedTimeout" ? "timeouts" : "stat_events";
      const { error } = await (supabase.from as any)(table).delete().eq("id", target.row.id);
      if (error) {
        toast({
          title: "Error",
          description: "Failed to undo the last event",
          variant: "destructive",
        });
        return;
      }
      if (target.kind === "syncedStat" && isGoalStat(target.row.stat_type)) {
        await removeLinkedAssist(
          selectedGame,
          {
            source: "synced",
            id: target.row.id,
            player_id: target.row.player_id,
            period_id: target.row.period_id,
            game_clock_seconds: target.row.game_clock_seconds,
            created_at: target.row.created_at,
          },
          { online: isOnline }
        );
      }
    }

    await updatePendingCount();

    // Reload everything with await to ensure IndexedDB reads complete
    await loadTimestampedEvents(selectedGame, selectedPeriod);
    await loadPeriodScores(selectedGame);
    await loadExclusionCounts(selectedGame);
    await load6v5Stats(selectedGame);
    await loadOpponentFoulCounts(selectedGame);

    toast({
      title: "Undone",
      description: isQueued ? "Last pending event removed (offline)" : "Last event removed",
    });
  };

  const handleDeleteEvent = async (eventId: string, isPending: boolean, isTimeout: boolean) => {
    if (!selectedGame) return;

    try {
      if (isPending) {
        // Handle pending (offline) events
        const { clearPendingStat, clearPendingTimeout } = await import("@/lib/offline");
        
        if (isTimeout) {
          // Queue id from "pending-timeout-{id}" (UUID, or a number for older items)
          const queueId = normalizePendingId(eventId.replace("pending-timeout-", ""));
          await clearPendingTimeout(queueId);
        } else {
          // Queue id from "pending-{id}" (UUID, or a number for older items)
          const queueId = normalizePendingId(eventId.replace("pending-", ""));
          const { getPendingStats } = await import("@/lib/offline");
          const queuedEvent: any = (await getPendingStats()).find((ps: any) => ps.id === queueId);
          await clearPendingStat(queueId);
          // Deleting a goal also removes its assist
          if (queuedEvent && isGoalStat(queuedEvent.statType)) {
            await removeLinkedAssist(
              selectedGame,
              {
                source: "queued",
                id: queuedEvent.id,
                player_id: queuedEvent.playerId,
                period_id: queuedEvent.periodId,
                game_clock_seconds: queuedEvent.gameClockSeconds,
                created_at: queuedEvent.timestamp,
              },
              { online: isOnline }
            );
          }
        }
        
        await updatePendingCount();
        toast({ title: "Deleted", description: "Pending event removed" });
      } else {
        // Handle synced (online) events
        if (!isOnline) {
          toast({
            title: "Offline",
            description: "Cannot delete synced events while offline",
            variant: "destructive",
          });
          return;
        }

        if (isTimeout) {
          const { error } = await (supabase.from as any)("timeouts")
            .delete()
            .eq("id", eventId);
          
          if (error) throw error;
        } else {
          const { data: syncedEvent } = await (supabase.from as any)("stat_events")
            .select("id, stat_type, player_id, period_id, game_clock_seconds, created_at")
            .eq("id", eventId)
            .maybeSingle();

          const { error } = await (supabase.from as any)("stat_events")
            .delete()
            .eq("id", eventId);
          
          if (error) throw error;

          // Deleting a goal also removes its assist
          if (syncedEvent && isGoalStat(syncedEvent.stat_type)) {
            await removeLinkedAssist(
              selectedGame,
              {
                source: "synced",
                id: syncedEvent.id,
                player_id: syncedEvent.player_id,
                period_id: syncedEvent.period_id,
                game_clock_seconds: syncedEvent.game_clock_seconds,
                created_at: syncedEvent.created_at,
              },
              { online: true }
            );
            await updatePendingCount();
          }
        }
        
        toast({ title: "Deleted", description: "Event removed" });
      }

      // Refresh all displays
      await loadTimestampedEvents(selectedGame, selectedPeriod);
      await loadPeriodScores(selectedGame);
      await loadExclusionCounts(selectedGame);
      await load6v5Stats(selectedGame);
      await loadOpponentFoulCounts(selectedGame);
    } catch (error) {
      console.error("Error deleting event:", error);
      toast({
        title: "Error",
        description: "Failed to delete event",
        variant: "destructive",
      });
    } finally {
      setDeleteEventId(null);
      setDeleteEventInfo(null);
    }
  };

  const getPeriodLabel = (num: number) => {
    if (num <= 4) return `Q${num}`;
    return `OT${num - 4}`;
  };

  const getRunningScore = () => {
    if (periodScores.length === 0 || !selectedPeriod) return null;
    
    const currentPeriod = periods.find(p => p.id === selectedPeriod);
    if (!currentPeriod) return null;
    
    // Check if there are any overtime periods
    const hasOvertime = periods.some(p => p.period_number > 4);
    
    const quarterScores: string[] = [];
    let finalTeam = 0;
    let finalOpp = 0;
    
    for (const ps of periodScores) {
      // Calculate per-period deltas from cumulative scores
      const prevPeriod = periodScores.find(p => p.period_number === ps.period_number - 1);
      const teamDelta = prevPeriod ? ps.team_score - prevPeriod.team_score : ps.team_score;
      const oppDelta = prevPeriod ? ps.opponent_score - prevPeriod.opponent_score : ps.opponent_score;
      
      quarterScores.push(`${getPeriodLabel(ps.period_number)}: ${teamDelta}-${oppDelta}`);
      
      if (ps.period_number === currentPeriod.period_number) {
        finalTeam = ps.team_score; // Already cumulative
        finalOpp = ps.opponent_score; // Already cumulative
        break;
      }
    }
    
    // Add pending goals to the current period's score only if using online scores
    // (offline periodScores already include pending stats)
    const isUsingOnlineScores = !periodScoresIncludePendingRef.current;
    
    let pendingGoals = 0;
    let pendingGoalsAgainst = 0;

    if (isUsingOnlineScores) {
      pendingGoals = timestampedEvents.filter((e: any) => 
        e.isPending && 
        e.period_id === selectedPeriod &&
        ['goal', 'ejection_shot_made', 'five_meter_taken_made', 'direct_shot_made'].includes(e.stat_type)
      ).length;
      
      pendingGoalsAgainst = timestampedEvents.filter((e: any) => 
        e.isPending && 
        e.period_id === selectedPeriod &&
        ['goal_against', 'five_meter_goal_against', 'five_on_six_goal_against'].includes(e.stat_type)
      ).length;
    }
    
    // Determine label for cumulative score
    const cumulativeLabel = currentPeriod.period_number === 4 && !hasOvertime ? "Final" : `Through ${getPeriodLabel(currentPeriod.period_number)}`;
    const pendingIndicator = (pendingGoals > 0 || pendingGoalsAgainst > 0) ? " (+pending)" : "";
    
    return `${quarterScores.join(" | ")} | ${cumulativeLabel}: ${finalTeam + pendingGoals}-${finalOpp + pendingGoalsAgainst}${pendingIndicator}`;
  };

  const handleCompleteGame = async () => {
    await loadGames();
    toast({
      title: "Game Completed",
      description: "Game marked as complete ✓",
    });
  };

  const handleReopenGame = async () => {
    if (!selectedGame) return;

    const { error } = await supabase
      .from("games")
      .update({ status: "in_progress" })
      .eq("id", selectedGame);

    if (!error) {
      await loadGames();
      toast({
        title: "Game Reopened",
        description: "You can now edit stats again",
      });
    }
  };

  const createNextPeriod = async (gameId: string, currentPeriodNumber: number) => {
    const nextPeriodNumber = currentPeriodNumber + 1;

    // Start the period on this device and queue it; it is created for real on the next sync.
    const createPeriodOffline = async () => {
      const { getCachedPeriods, cachePeriods, queuePendingPeriod } = await import("@/lib/offline");
      const cached = await getCachedPeriods(gameId);
      const existing = cached.find((p: any) => p.period_number === nextPeriodNumber);

      let periodId: string;
      let nextList = cached;
      if (existing) {
        periodId = existing.id;
      } else {
        periodId = `offline-period-${generateOfflineId()}`;
        nextList = [
          ...cached,
          { id: periodId, game_id: gameId, period_number: nextPeriodNumber, created_at: new Date().toISOString() },
        ].sort((a: any, b: any) => a.period_number - b.period_number);
        await cachePeriods(gameId, nextList);
        await queuePendingPeriod({ id: periodId, gameId, periodNumber: nextPeriodNumber, timestamp: Date.now() });
        await updatePendingCount();
      }

      localStorage.setItem(`selectedPeriodId_${gameId}`, periodId);
      setPeriods(nextList as Period[]);
      setSelectedPeriod(periodId);
      toast({
        title: `${getPeriodLabel(nextPeriodNumber)} Started`,
        description: `Now tracking ${getPeriodLabel(nextPeriodNumber)} (offline) - Will sync when online`,
      });
      return true;
    };

    if (!navigator.onLine) {
      return createPeriodOffline();
    }
    
    let data: any = null;
    let error: any = null;
    try {
      const result = await (supabase.from as any)("periods")
        .insert({
          game_id: gameId,
          period_number: nextPeriodNumber,
        })
        .select()
        .single();
      data = result.data;
      error = result.error;
    } catch (thrown) {
      error = thrown;
    }

    if (error && isNetworkError(error)) {
      console.warn('[createNextPeriod] Connection issue, starting period offline:', error);
      return createPeriodOffline();
    }

    if (error) {
      toast({
        title: "Error Creating Period",
        description: `Failed to start ${getPeriodLabel(nextPeriodNumber)}: ${error.message}`,
        variant: "destructive",
      });
      console.error("Period creation error:", error);
      return false;
    }
    
    if (data) {
      // Save and select the new period first, so loadPeriods restores it
      // instead of snapping back to the previously saved (earlier) quarter
      localStorage.setItem(`selectedPeriodId_${gameId}`, data.id);
      setSelectedPeriod(data.id);
      await loadPeriods(gameId);
      toast({
        title: `${getPeriodLabel(nextPeriodNumber)} Started`,
        description: `Now tracking ${getPeriodLabel(nextPeriodNumber)}`,
      });
      return true;
    }
    
    return false;
  };

  const handleEndQuarter = async () => {
    if (!selectedGame || !selectedPeriod) return;

    const currentPeriod = periods.find(p => p.id === selectedPeriod);
    if (!currentPeriod) return;

    const nextPeriodNumber = currentPeriod.period_number + 1;
    
    // Check if next period already exists
    const nextPeriod = periods.find(p => p.period_number === nextPeriodNumber);
    
    if (nextPeriod) {
      // Period exists, just switch to it
      setSelectedPeriod(nextPeriod.id);
      localStorage.setItem(`selectedPeriodId_${selectedGame}`, nextPeriod.id);
      toast({
        title: `${getPeriodLabel(nextPeriodNumber)} Started`,
        description: `Now tracking ${getPeriodLabel(nextPeriodNumber)}`,
      });
    } else {
      // Period doesn't exist (overtime), create it
      if (nextPeriodNumber > 4) {
        // Never silently create overtime - a mis-tap here makes a regulation
        // game look like it went to OT
        setOvertimeConfirmOpen(true);
        return;
      }
      const success = await createNextPeriod(selectedGame, currentPeriod.period_number);
      if (success) {
        console.log(`Successfully created ${getPeriodLabel(nextPeriodNumber)}`);
      }
    }
  };

  const currentGame = games.find(g => g.id === selectedGame);
  const isGameCompleted = currentGame?.status === "completed";

  // Wait for team data to load before checking onboarding
  if (teamLoading) {
    return <AppLoadingScreen />;
  }

  // Handle onboarding flow for new users (after team has loaded)
  if (user && !isOnboardingComplete) {
    if (currentStep === 'welcome') {
      return <WelcomeDialog onComplete={() => completeStep('welcome')} onSkip={skipOnboarding} />;
    }
    
    if (currentStep === 'team' && !team) {
      return (
        <TeamSetupDialog 
          onComplete={async () => {
            // Refetch and get the returned team data directly
            const newTeam = await refetchTeam();
            if (newTeam) {
              completeStep('team');
            } else {
              // Retry once if the first fetch didn't return data
              setTimeout(async () => {
                await refetchTeam();
                completeStep('team');
              }, 500);
            }
          }} 
          onSkip={() => {
            skipOnboarding();
          }}
        />
      );
    }
    
    if (currentStep === 'players') {
      // Handle loading state while team is being fetched after creation
      if (!team) {
        // Trigger a retry fetch
        setTimeout(() => refetchTeam(), 300);
        return (
          <div className="flex items-center justify-center min-h-screen bg-background">
            <div className="text-center">
              <div className="h-8 w-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              <p className="text-muted-foreground">Setting up your team...</p>
            </div>
          </div>
        );
      }
      return (
        <PlayerSetupDialog 
          teamId={team.id}
          onComplete={() => completeStep('players')}
          onSkip={() => completeStep('players')}
        />
      );
    }
    
    if (currentStep === 'tour') {
      // Only show tour if prerequisites are met (team exists and at least one game)
      if (!team || games.length === 0) {
        // Auto-skip tour and mark onboarding complete
        skipOnboarding();
        toast({
          title: "Welcome!",
          description: "Create your first game to unlock all features!"
        });
        return null;
      }
      return <FeatureTour onComplete={() => completeStep('tour')} onSkip={skipOnboarding} />;
    }
  }

  return (
    <>
      {!team ? (
        // Welcome screen when no team
        <div className="min-h-screen bg-background">
          <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-10">
            <div className="container mx-auto px-4 py-4 flex items-center justify-between">
              <div className="flex items-center">
                <img src={fluxLogo} alt="Flux" className="h-12 w-auto" />
              </div>
              <Button
                variant="default"
                onClick={() => navigate("/app/settings")}
              >
                <SettingsIcon className="h-4 w-4 mr-2" />
                Settings
              </Button>
            </div>
          </header>
          
          <div className="container mx-auto px-4 py-12 flex items-center justify-center min-h-[80vh]">
            <Card className="max-w-md w-full">
              <CardHeader>
                <CardTitle>Welcome to Flux!</CardTitle>
                <CardDescription>
                  Create your water polo team to start tracking game stats
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button 
                  onClick={() => navigate("/app/settings")} 
                  className="w-full"
                  size="lg"
                >
                  <Plus className="mr-2 h-5 w-5" />
                  Create Team in Settings
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : (
        // Main app when team exists
        <>
          {/* Feature Tour Overlay */}
          {!isOnboardingComplete && currentStep === 'tour' && (
            <FeatureTour 
              onComplete={() => completeStep('tour')} 
              onSkip={() => skipOnboarding()}
            />
          )}

            <div className="min-h-screen bg-background">
      {/* Top Bar */}
      <div className="bg-card border-b p-4 space-y-3">
        <div className="flex items-center justify-between">
          <img src={fluxLogo} alt="FLUX Water Polo Stats" className="h-10 md:h-14 lg:h-20 w-auto" />

          {/* Team switcher + sync badge (md+) */}
          <div className="hidden md:flex items-center gap-3">
            <TeamSwitcher />
            <SyncStatusBadge />
          </div>
          
          <div className="flex flex-wrap gap-2 md:flex-nowrap">
            {selectedGame && !isGameCompleted && (
              <Button
                variant="default"
                size="sm"
                onClick={() => setReviewDialogOpen(true)}
                className="text-xs md:text-sm"
              >
                <CheckCircle2 className="h-4 w-4 mr-1 md:mr-2" />
                <span className="hidden sm:inline">Complete Game</span>
                <span className="sm:hidden">Complete</span>
              </Button>
            )}
            {isGameCompleted && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleReopenGame}
                className="text-xs md:text-sm"
              >
                <Lock className="h-4 w-4 mr-1 md:mr-2" />
                <span className="hidden sm:inline">Reopen Game</span>
                <span className="sm:hidden">Reopen</span>
              </Button>
            )}
            <Button
              variant="default"
              size="sm"
              onClick={() => navigate("/app/settings#game-management")}
              className="text-xs md:text-sm"
            >
              <Plus className="h-4 w-4 mr-1 md:mr-2" />
              <span className="hidden sm:inline">New Game</span>
              <span className="sm:hidden">New</span>
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => navigate("/app/stats")}
              className="shrink-0"
            >
              <TrendingUp className="h-5 w-5" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate("/app/settings")}
              className="text-xs md:text-sm shrink-0"
            >
              <SettingsIcon className="h-4 w-4 mr-1 md:mr-2" />
              <span className="hidden sm:inline">Settings</span>
              <span className="sm:hidden">Settings</span>
            </Button>
          </div>
        </div>
        
        {/* Badge visible only on mobile, below logo */}
        <div className="md:hidden flex items-center justify-between gap-2">
          <TeamSwitcher />
          <SyncStatusBadge />
        </div>
        
        <div className="grid grid-cols-2 gap-3" data-tour="game-selector">
          {!navigator.onLine && games.length === 1 ? (
            // Offline locked game - show as static card
            <div className="px-3 py-2 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-md">
              <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-xs px-1.5 py-0 shrink-0 bg-amber-100 dark:bg-amber-900/30 border-amber-300 dark:border-amber-700">
                    {games[0].game_type === 'tournament' ? 'T' : 
                     games[0].game_type === 'playoff' ? 'P' : 'L'}
                  </Badge>
                  <span className="text-xs text-amber-900 dark:text-amber-100 font-medium">
                    {format(parseLocalDate(games[0].date), 'MMM d')}
                  </span>
                </div>
                <span className="text-sm text-amber-900 dark:text-amber-100">vs {games[0].opponent}</span>
              </div>
              <div className="flex items-center gap-1 mt-1 text-xs text-amber-700 dark:text-amber-300">
                <Lock className="h-3 w-3" />
                <span>Offline Mode</span>
              </div>
            </div>
          ) : (
            // Normal dropdown for online mode
            <Select value={selectedGame} onValueChange={setSelectedGame}>
              <SelectTrigger className="h-auto min-h-[40px]">
                <SelectValue placeholder="Select game to view or edit">
                  {selectedGame && games.find(g => g.id === selectedGame) && (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 py-1 text-left">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-xs px-1.5 py-0 shrink-0">
                          {games.find(g => g.id === selectedGame)?.game_type === 'tournament' ? 'T' : 
                           games.find(g => g.id === selectedGame)?.game_type === 'playoff' ? 'P' : 'L'}
                        </Badge>
                        <span className="text-xs text-foreground font-medium">
                          {format(parseLocalDate(games.find(g => g.id === selectedGame)!.date), 'MMM d')}
                        </span>
                      </div>
                      <span className="text-sm">vs {games.find(g => g.id === selectedGame)?.opponent}</span>
                    </div>
                  )}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {games.map((game) => {
                  const gameTypeLabel = game.game_type === 'tournament' ? 'T' : game.game_type === 'playoff' ? 'P' : 'L';
                  return (
                    <SelectItem key={game.id} value={game.id}>
                      <div className="flex items-center gap-2 w-full">
                        <Badge variant="outline" className="text-xs px-1.5 py-0">
                          {gameTypeLabel}
                        </Badge>
                        <span className="text-xs text-foreground font-medium">
                          {format(parseLocalDate(game.date), 'MMM d')}
                        </span>
                        <span>vs {game.opponent}</span>
                        {game.status === "completed" && (
                          <CheckCircle2 className="h-4 w-4 text-green-600 ml-auto" />
                        )}
                      </div>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          )}
        </div>

        {/* Offline Mode Preparation */}
        <OfflineReadyButton gameId={selectedGame} teamId={team?.id || null} />

        {getRunningScore() && (
          <div className="text-sm font-medium text-center bg-muted rounded p-2">
            {getRunningScore()}
          </div>
        )}

        {/* 6v5 and 5v6 Stats */}
        {selectedGame && (
          <div className="grid grid-cols-2 gap-4" data-tour="stat-summary">
            <Card className="rounded-2xl shadow-sm border-gray-200 p-5 bg-white">
              <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                6 on 5 Offense
              </div>
              <div className="text-3xl font-bold text-[#007AFF]">
                {sixOnFiveStats.made}/{sixOnFiveStats.attempts}
              </div>
              {sixOnFiveStats.attempts > 0 && (
                <div className="text-sm text-gray-600 mt-1">
                  {((sixOnFiveStats.made / sixOnFiveStats.attempts) * 100).toFixed(0)}% conversion
                </div>
              )}
            </Card>
            <Card className="rounded-2xl shadow-sm border-gray-200 p-5 bg-white">
              <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                5 on 6 Defense
              </div>
              <div className="text-3xl font-bold text-[#007AFF]">
                {fiveOnSixStats.stops}/{fiveOnSixStats.attempts}
              </div>
              {fiveOnSixStats.attempts > 0 && (
                <div className="text-sm text-gray-600 mt-1">
                  {((fiveOnSixStats.stops / fiveOnSixStats.attempts) * 100).toFixed(0)}% stops
                </div>
              )}
              <Button 
                variant="outline" 
                size="sm" 
                className="w-full mt-3"
                onClick={handle5v6Kill}
                disabled={!selectedGame || !selectedPeriod || isGameCompleted}
              >
                5v6 KILL
              </Button>
            </Card>
          </div>
        )}


        {/* 7v6 Mode Toggle */}
        {selectedGame && (
          <Card className="p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Switch 
                  checked={sevenOnSixMode}
                  onCheckedChange={handle7v6Toggle}
                  disabled={isGameCompleted}
                />
                <span className="text-sm font-medium">7v6 Mode</span>
                {sevenOnSixMode && goalieCapNumber && selectedFieldPlayer && (
                  <Badge variant="secondary" className="text-xs">
                    #{selectedFieldPlayer.jersey_number} wearing cap #{goalieCapNumber}
                  </Badge>
                )}
              </div>
              {sevenOnSixMode && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    // Reset and start over
                    setSelectedFieldPlayer(null);
                    setGoalieCapNumber("");
                    setCapSwitchDialogOpen(true);
                  }}
                  disabled={isGameCompleted}
                >
                  Change Cap
                </Button>
              )}
            </div>
          </Card>
        )}

        {/* Opponent Fouls Summary */}
        {Object.keys(opponentExclusions).length > 0 && (
          <Card className="p-3">
            <h3 className="text-xs font-semibold text-gray-600 mb-2 uppercase">Opponent Fouls</h3>
            <div className="flex flex-wrap gap-2">
              {Object.entries(opponentExclusions)
                .sort(([a], [b]) => Number(a) - Number(b))
                .map(([capNum, counts]) => {
                  const exclusionEvents = counts.events.filter(e => 
                    ["earned_exclusion", "major_foul_against", "goalie_ex_five_meter", "double_exclusion"].includes(e.stat_type)
                  );
                  const fiveMeterEvents = counts.events.filter(e => 
                    ["earned_five_meter", "five_meter_against"].includes(e.stat_type)
                  );
                  
                  const formatTime = (seconds: number) => {
                    const mins = Math.floor(seconds / 60);
                    const secs = seconds % 60;
                    return `${mins}:${secs.toString().padStart(2, '0')}`;
                  };
                  
                  const getPeriodLabel = (num: number) => num <= 4 ? `Q${num}` : `OT${num - 4}`;
                  
                  return (
                    <div key={capNum} className="flex gap-1">
                      <Badge 
                        variant={(counts.exclusions + counts.fiveMeters) >= 3 ? "destructive" : "secondary"}
                        className="text-xs"
                      >
                        #{capNum}
                      </Badge>
                      {counts.exclusions > 0 && (
                        <Popover>
                          <PopoverTrigger asChild>
                            <Badge variant="outline" className="text-xs cursor-pointer hover:bg-muted">
                              {counts.exclusions}X
                            </Badge>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-2" align="start">
                            <div className="text-xs font-semibold mb-1">Exclusions</div>
                            <div className="space-y-1">
                              {exclusionEvents.map((event, idx) => (
                                <div key={idx} className="text-xs text-muted-foreground">
                                  {getPeriodLabel(event.period_number)} @ {formatTime(event.game_clock_seconds)}
                                </div>
                              ))}
                            </div>
                          </PopoverContent>
                        </Popover>
                      )}
                      {counts.fiveMeters > 0 && (
                        <Popover>
                          <PopoverTrigger asChild>
                            <Badge variant="outline" className="text-xs cursor-pointer hover:bg-muted">
                              {counts.fiveMeters}×5M
                            </Badge>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-2" align="start">
                            <div className="text-xs font-semibold mb-1">5-Meter Fouls</div>
                            <div className="space-y-1">
                              {fiveMeterEvents.map((event, idx) => (
                                <div key={idx} className="text-xs text-muted-foreground">
                                  {getPeriodLabel(event.period_number)} @ {formatTime(event.game_clock_seconds)}
                                </div>
                              ))}
                            </div>
                          </PopoverContent>
                        </Popover>
                      )}
                    </div>
                  );
                })}
            </div>
          </Card>
        )}

        {/* Team 5M Button */}
        {selectedGame && selectedPeriod && !isGameCompleted && (
          <Button
            variant="ios-secondary"
            className="w-full"
            onClick={() => setTeam5mDialogOpen(true)}
          >
            Team 5M Earned
          </Button>
        )}


        {showShotDetails && (
          <>
            {/* Control Bar */}
            <Card className="p-3 bg-gray-50">
              <div className="space-y-3">
                {/* Toggle Switch Row */}
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">View:</span>
                  <div className="flex items-center gap-2">
                    <span className={statsViewMode === 'game' ? 'text-sm font-semibold' : 'text-sm text-gray-500'}>
                      Full Game
                    </span>
                    <Switch 
                      checked={statsViewMode === 'period'}
                      onCheckedChange={(checked) => {
                        setStatsViewMode(checked ? 'period' : 'game');
                        if (checked && !selectedStatsPeriod) {
                          setSelectedStatsPeriod(selectedPeriod);
                        }
                      }}
                    />
                    <span className={statsViewMode === 'period' ? 'text-sm font-semibold' : 'text-sm text-gray-500'}>
                      Period
                    </span>
                  </div>
                </div>

                {/* Period Selector Buttons (only show in period mode) */}
                {statsViewMode === 'period' && periods.length > 0 && (
                  <div className="flex gap-2">
                    {periods.map((period) => (
                      <Button
                        key={period.id}
                        variant={selectedStatsPeriod === period.id ? "default" : "outline"}
                        size="sm"
                        onClick={() => setSelectedStatsPeriod(period.id)}
                        className="flex-1"
                      >
                        {getPeriodLabel(period.period_number)}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            </Card>

            {/* Shot Detail Summary */}
            <ShotDetailSummary 
              gameId={selectedGame} 
              periodId={statsViewMode === 'game' ? null : selectedStatsPeriod}
              key={`shot-details-${selectedGame}-${statsViewMode}-${selectedStatsPeriod}`}
            />

            {/* Goalie Shots Against Summary */}
            <GoalieShotsAgainstSummary 
              gameId={selectedGame} 
              periodId={statsViewMode === 'game' ? null : selectedStatsPeriod}
              key={`shots-against-${selectedGame}-${statsViewMode}-${selectedStatsPeriod}`}
            />
          </>
        )}

        {/* Shot Stats Toggle - Always visible when game selected */}
        {selectedGame && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowShotDetails(!showShotDetails)}
            className="w-full text-xs"
          >
            {showShotDetails ? "Hide" : "Show"} Shot Stats
          </Button>
        )}

        {/* Current Quarter Tracking & Controls */}
        {selectedPeriod && !isGameCompleted && (
          <div className="space-y-3" data-tour="period-selector">
            <div className="flex items-center justify-center gap-2 bg-[#007AFF]/10 text-[#007AFF] rounded-2xl p-3">
              <div className="h-2 w-2 rounded-full bg-[#007AFF] animate-pulse"></div>
              <span className="text-sm font-semibold">
                TRACKING: {periods.find(p => p.id === selectedPeriod) 
                  ? getPeriodLabel(periods.find(p => p.id === selectedPeriod)!.period_number)
                  : 'Loading...'}
              </span>
            </div>
            
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPeriodSelectorOpen(true)}
                className="w-full"
              >
                View All Quarters
              </Button>
              <Button
                variant="default"
                size="sm"
                onClick={handleEndQuarter}
                className="w-full"
              >
                {periods.find(p => p.id === selectedPeriod)?.period_number === 4 
                  ? "End Q4" 
                  : "End Quarter"}
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </div>
        )}
        
        {selectedPeriod && isGameCompleted && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPeriodSelectorOpen(true)}
            className="w-full"
          >
            View All Quarters
          </Button>
        )}

        {isGameCompleted && (
          <div className="flex items-center justify-center gap-2 bg-primary/10 text-primary rounded p-2">
            <Lock className="h-4 w-4" />
            <span className="text-sm font-medium">COMPLETED - Read Only</span>
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className="p-4 pb-24 space-y-4">
        {/* Instructional text when no game selected */}
        {!selectedGame && (
          <Card className="p-8 text-center">
            <p className="text-muted-foreground text-lg mb-2">
              Ready to start tracking stats
            </p>
            <p className="text-sm text-muted-foreground">
              Click the "New Game" button above to begin
            </p>
          </Card>
        )}

        {/* Player Tiles - No Game Selected */}
        {!selectedGame && (
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
            {players.length > 0 ? (
              players.map((player) => (
                <PlayerTile
                  key={player.id}
                  player={player}
                  onClick={() => {}}
                  disabled={true}
                />
              ))
            ) : (
              <div className="col-span-full">
                <Card className="p-8 text-center">
                  <p className="text-muted-foreground text-lg mb-2">
                    No players added yet
                  </p>
                  <p className="text-sm text-muted-foreground mb-4">
                    Add players in Settings to get started
                  </p>
                  <Button onClick={() => navigate('/app/settings')}>
                    <SettingsIcon className="h-4 w-4 mr-2" />
                    Go to Settings
                  </Button>
                </Card>
              </div>
            )}
          </div>
        )}

        {/* Quick / Detailed stat entry toggle */}
        {selectedGame && !isGameCompleted && (
          <QuickModeToggle quickMode={quickMode} onChange={setQuickMode} />
        )}

        {/* Players Grid */}
        {selectedGame && (
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3" data-tour="player-grid">
            {players.length > 0 ? (
              players.map((player) => {
                const exclusions = playerExclusions[player.id] || 0;
                const isFouledOut = exclusions >= 3;
                const isEjected = !!playerEjected[player.id];
                // Show the cap indicator on the FIELD PLAYER wearing the goalie cap
                const isSwitchedCap = sevenOnSixMode && 
                                      selectedFieldPlayer && 
                                      player.id === selectedFieldPlayer.id;
                const override = capOverrides.find(o => o.player_id === player.id);
                
                return (
                  <PlayerTile
                    key={player.id}
                    player={player}
                    onClick={() => handlePlayerClick(player)}
                    exclusionCount={exclusions}
                    disabled={isFouledOut || isGameCompleted}
                    isEjected={isEjected}
                    isSwitchedCap={isSwitchedCap}
                    switchedCapNumber={isSwitchedCap ? goalieCapNumber : undefined}
                    temporaryCapNumber={override?.temporary_jersey_number}
                    originalCapNumber={override?.original_jersey_number}
                  />
                );
              })
            ) : (
              // Generic numbered tiles when no players exist
              Array.from({ length: 13 }, (_, i) => (
                <Card key={i} className="p-4 text-center opacity-50">
                  <div className="text-2xl font-bold text-foreground">
                    {i + 1}
                  </div>
                  <div className="text-xs text-muted-foreground">No player</div>
                </Card>
              ))
            )}
          </div>
        )}

        {/* Timeout Manager */}
        {selectedGame && selectedPeriod && !isGameCompleted && (
          <TimeoutManager
            gameId={selectedGame}
            periodId={selectedPeriod}
            currentPeriodNumber={periods.find(p => p.id === selectedPeriod)?.period_number || 1}
            onTimeoutRecorded={() => {
              loadTimestampedEvents(selectedGame, selectedPeriod);
            }}
          />
        )}

        {/* Game Log */}
        {selectedGame && timestampedEvents.length > 0 && (
          <Card className="p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold">
                Game Log - {periods.find(p => p.id === selectedPeriod) 
                  ? getPeriodLabel(periods.find(p => p.id === selectedPeriod)!.period_number)
                  : 'Loading...'}
              </h3>
              <Button 
                variant="outline" 
                size="sm"
                onClick={handleUndo} 
                disabled={isGameCompleted}
              >
                <Undo className="h-4 w-4 mr-2" />
                Undo Last Event
              </Button>
            </div>
     <div className="space-y-2 max-h-96 overflow-y-auto">
      {calculateEventScores(timestampedEvents)
        .filter((event: any) => event.period_id === selectedPeriod)
        .map((event: any) => (
        <div 
          key={event.id} 
          className={`flex items-center justify-between text-sm py-2 border-b last:border-0 ${
            event.isPending ? 'bg-amber-50 -mx-3 px-3 rounded-lg' : ''
          }`}
        >
          <div className="flex items-center gap-3">
            <span className="font-mono text-muted-foreground w-12">
              {formatTime(event.game_clock_seconds)}
            </span>
            {event.isTimeout ? (
              <span>
                {event.team_type === 'team' ? 'Team' : 'Opponent'} - {event.timeout_type === 'full' ? 'Full' : ':30'} Timeout
              </span>
            ) : (
              <span>
                {event.value?.team_earned 
                  ? "Team" 
                  : formatPlayerName(event.players)}
              </span>
            )}
            {event.isPending && (
              <span className="text-[10px] font-semibold text-amber-600 bg-amber-100 px-1.5 py-0.5 rounded">
                PENDING
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className="font-medium">
              {event.isTimeout ? 'Timeout' : getStatLabel(event.stat_type, event.value)}
            </span>
            {!event.isTimeout && (
              <span className="font-mono text-sm bg-primary/10 px-2 py-1 rounded">
                {event.scoreAfter}
              </span>
            )}
            {!isGameCompleted && (
              <button
                onClick={() => {
                  const label = event.isTimeout 
                    ? `${event.team_type === 'team' ? 'Team' : 'Opponent'} Timeout`
                    : `#${event.players.jersey_number} ${getStatLabel(event.stat_type, event.value)}`;
                  setDeleteEventId(event.id);
                  setDeleteEventInfo({
                    isPending: event.isPending,
                    isTimeout: event.isTimeout,
                    label,
                    time: formatTime(event.game_clock_seconds)
                  });
                }}
                className="p-1.5 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                aria-label="Delete event"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      ))}
            </div>
          </Card>
        )}
      </div>

      {/* Bottom Actions */}
      <div className="fixed bottom-0 left-0 right-0 bg-card border-t p-4 flex gap-2">
        <Button 
          variant="outline" 
          onClick={handleUndo} 
          className="flex-1"
          disabled={isGameCompleted}
        >
          <Undo className="h-4 w-4 mr-2" />
          Undo
        </Button>
        <Button variant="outline" onClick={() => navigate("/app/stats")} className="flex-1">
          <Download className="h-4 w-4 mr-2" />
          Export
        </Button>
      </div>

      {/* Player Stat Pad Overlay */}
      <AnimatePresence mode="wait">
        {selectedPlayer && !isGameCompleted && (
          <PlayerStatPad
            key={selectedPlayer.id}
            player={selectedPlayer}
            allPlayers={players}
            onSubmit={handleStatSubmit}
            onCancel={() => setSelectedPlayer(null)}
            periodLabel={selectedPeriod ? getPeriodLabel(periods.find(p => p.id === selectedPeriod)?.period_number || 1) : undefined}
          />
        )}
      </AnimatePresence>

      {/* Game Review Dialog */}
      {selectedGame && currentGame && (
        <GameReviewDialog
          open={reviewDialogOpen}
          onOpenChange={setReviewDialogOpen}
          gameId={selectedGame}
          opponent={currentGame.opponent}
          onComplete={handleCompleteGame}
        />
      )}

      {/* Period Selector Dialog */}
      <PeriodSelectorDialog
        open={periodSelectorOpen}
        onOpenChange={setPeriodSelectorOpen}
        periods={periods}
        currentPeriodId={selectedPeriod}
        onSelectPeriod={setSelectedPeriod}
        periodScores={periodScores}
        gameId={selectedGame}
        onPeriodDeleted={() => {
          if (selectedGame) {
            loadPeriods(selectedGame);
            loadPeriodScores(selectedGame);
          }
        }}
      />

      {/* Cap Switch Dialog - Step 1: Select field player */}
      <CapSwitchDialog
        open={capSwitchDialogOpen}
        onOpenChange={setCapSwitchDialogOpen}
        players={players}
        onCapSelect={handleFieldPlayerSelect}
      />

      {/* Team 5M TimeEntryDialog */}
      <TimeEntryDialog
        open={team5mDialogOpen}
        onClose={() => setTeam5mDialogOpen(false)}
        onSubmit={(timeInSeconds, opponentCapNumber) => {
          handleTeam5mTimeSubmit(timeInSeconds, opponentCapNumber);
        }}
        playerNumber="--"
        playerName="Team 5M Earned"
        periodLabel={selectedPeriod ? getPeriodLabel(periods.find(p => p.id === selectedPeriod)?.period_number || 1) : undefined}
        statType="earned_five_meter"
        hideOpponentCap={team5mClockOnly}
      />

      {/* Goalie Cap Selection Dialog - Step 2: Select which goalie cap */}
      <GoalieCapSelectionDialog
        open={goalieCapSelectionOpen}
        onOpenChange={setGoalieCapSelectionOpen}
        fieldPlayer={selectedFieldPlayer}
        players={players}
        onGoalieSelect={handleGoalieCapSelect}
      />
        </div>

      {/* Footer */}
        <footer className="border-t border-border/40 py-4 mt-8">
          <div className="container mx-auto px-4">
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 text-xs text-muted-foreground">
              <span>© {new Date().getFullYear()} FluxPolo</span>
              <span className="hidden sm:inline">|</span>
              <Link to="/privacy" className="hover:text-primary transition-colors">
                Privacy Policy
              </Link>
              <span className="hidden sm:inline">|</span>
              <Link to="/terms" className="hover:text-primary transition-colors">
                Terms of Service
              </Link>
            </div>
          </div>
        </footer>
        </>
      )}

      {/* Delete Event Confirmation Dialog */}
      <AlertDialog open={deleteEventId !== null} onOpenChange={(open) => !open && setDeleteEventId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Event?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteEventInfo && (
                <>
                  Are you sure you want to delete this event?
                  <div className="mt-2 p-2 bg-muted rounded text-foreground font-medium">
                    {deleteEventInfo.time} - {deleteEventInfo.label}
                    {deleteEventInfo.isPending && " (pending)"}
                  </div>
                  <p className="mt-2 text-sm">
                    This action cannot be undone. The score will be recalculated.
                  </p>
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (deleteEventId && deleteEventInfo) {
                  handleDeleteEvent(deleteEventId, deleteEventInfo.isPending, deleteEventInfo.isTimeout);
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Overtime Confirmation Dialog */}
      <AlertDialog open={overtimeConfirmOpen} onOpenChange={setOvertimeConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Is the game going to overtime?</AlertDialogTitle>
            <AlertDialogDescription>
              Regulation is over. Only start an overtime period if the game is actually
              tied and continuing — otherwise finish the game so it doesn't show an extra period.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col gap-2 sm:flex-row">
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              variant="outline"
              onClick={() => {
                setOvertimeConfirmOpen(false);
                setReviewDialogOpen(true);
              }}
            >
              End Game
            </Button>
            <AlertDialogAction
              onClick={async () => {
                setOvertimeConfirmOpen(false);
                const currentPeriod = periods.find(p => p.id === selectedPeriod);
                if (selectedGame && currentPeriod) {
                  await createNextPeriod(selectedGame, currentPeriod.period_number);
                }
              }}
            >
              Start Overtime
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
