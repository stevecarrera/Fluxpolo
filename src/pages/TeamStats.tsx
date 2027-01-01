import { playedGoalie, playedField } from "@/lib/goalie";
import { parseLocalDate } from "@/lib/dateUtils";
import { useState, useEffect } from "react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useTeamAccess } from "@/hooks/useTeamAccess";
import { useSyncContext } from "@/contexts/SyncContext";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useShowGoalsByPhase } from "@/hooks/useShowGoalsByPhase";
import { getLockedOfflineGame, getCachedGame } from "@/lib/offline";
import { computeCumulativePeriodScores, rowToQueuedStat } from "@/lib/offlineMerge";
import { getOfflineGameSnapshot, refreshGameEventCacheInBackground } from "@/lib/offlineGameData";
import { aggregateStatsByPlayer, totalsToViewRow } from "@/lib/offlineStatAggregate";
import { UnsyncedExportWarning } from "@/components/UnsyncedExportWarning";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ArrowLeft, Download, WifiOff, FileSpreadsheet } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { QuarterAnalysis } from "@/components/QuarterAnalysis";
import { GameFilterSelector } from "@/components/GameFilterSelector";
import { ExportGamePdfDialog } from "@/components/ExportGamePdfDialog";
import { ExportSeasonPdfDialog } from "@/components/ExportSeasonPdfDialog";
import { ExportStatSheetDialog } from "@/components/ExportStatSheetDialog";

import SpecialSituationsRings from "@/components/SpecialSituationsRings";
import { GoalsByPhaseCard } from "@/components/GoalsByPhaseCard";
import { type DbPlayerSeasonTotals, type DbGame } from "@/types/database";

interface PlayerGameStats {
  player_id: string;
  game_id: string;
  jersey_number: number;
  first_name: string;
  last_name: string;
  is_goalie: boolean;
  goals: number;
  assists: number;
  shot_on_goal: number;
  shot_miss: number;
  post_bar: number;
  steals: number;
  turnovers: number;
  off_turnover: number;
  blocks: number;
  ex_five_meter: number;
  earned_five_meter: number;
  major_foul_against: number;
  five_meter_taken_made: number;
  five_meter_taken_miss: number;
  ejection_shot_made: number;
  ejection_shot_miss: number;
  direct_shot_made: number;
  direct_shot_miss: number;
  sprint_won: number;
  sprint_lost: number;
  five_on_six_blocks: number;
  five_on_six_steals: number;
  five_on_six_save: number;
  five_on_six_goal_against: number;
  saves: number;
  goals_against: number;
  five_meter_save: number;
  five_meter_against: number;
  five_meter_goal_against: number;
  five_meter_miss: number;
  goalie_ex_five_meter: number;
  hasPendingStats?: boolean;
}

export default function TeamStats() {
  const { team } = useTeamAccess();
  const isCollegeTeam = ["Community College", "College"].includes(team?.level || "");
  const { registerSyncCallback, unregisterSyncCallback } = useSyncContext();
  const isOnline = useOnlineStatus();
  const { showGoalsByPhase } = useShowGoalsByPhase();
  const { toast } = useToast();
  const [playerStats, setPlayerStats] = useState<DbPlayerSeasonTotals[]>([]);
  const [goalieStats, setGoalieStats] = useState<DbPlayerSeasonTotals[]>([]);
  const [games, setGames] = useState<DbGame[]>([]);
  const [selectedGame, setSelectedGame] = useState<string>("");
  const [selectedGameIds, setSelectedGameIds] = useState<string[]>(() => {
    if (!team?.id) return [];
    const stored = localStorage.getItem(`selectedGameIds_${team.id}`);
    return stored ? JSON.parse(stored) : [];
  });
  const [gameStats, setGameStats] = useState<PlayerGameStats[]>([]);
  const [periodScores, setPeriodScores] = useState<any[]>([]);
  const [timestampedEvents, setTimestampedEvents] = useState<any[]>([]);
  const [selectedLeaderStat, setSelectedLeaderStat] = useState<string>("goals_pg");
  const [gameOpponentStats, setGameOpponentStats] = useState<any[]>([]);
  const [capOverridesForGame, setCapOverridesForGame] = useState<{
    player_id: string;
    original_jersey_number: string;
    temporary_jersey_number: string;
  }[]>([]);
  const [activeTab, setActiveTab] = useState<string>(() => {
    return localStorage.getItem('teamStatsActiveTab') || 'game';
  });
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [showSeasonExportDialog, setShowSeasonExportDialog] = useState(false);
  const [showSeasonSheetDialog, setShowSeasonSheetDialog] = useState(false);
  const [showGameSheetDialog, setShowGameSheetDialog] = useState(false);

  const navigate = useNavigate();

  useEffect(() => {
    if (team) {
      loadStats();
      loadGames();
    }
  }, [team]);

  useEffect(() => {
    if (selectedGame) {
      loadGameStats(selectedGame);
      loadPeriodScores(selectedGame);
      loadTimestampedEvents(selectedGame);
      loadGameOpponentStats(selectedGame);
    }
  }, [selectedGame]);

  // Reload stats when selected games change
  useEffect(() => {
    loadStats();
  }, [selectedGameIds, games]);

  // Save active tab to localStorage
  useEffect(() => {
    localStorage.setItem('teamStatsActiveTab', activeTab);
  }, [activeTab]);

  // Save selected game IDs to localStorage
  useEffect(() => {
    if (team?.id) {
      localStorage.setItem(`selectedGameIds_${team.id}`, JSON.stringify(selectedGameIds));
    }
  }, [selectedGameIds, team?.id]);


  // Register sync callback to refresh data after sync
  useEffect(() => {
    const callback = () => {
      if (selectedGame) {
        loadGameStats(selectedGame);
        loadPeriodScores(selectedGame);
        loadTimestampedEvents(selectedGame);
        loadGameOpponentStats(selectedGame);
      }
      if (selectedGameIds.length > 0) {
        loadStats();
      }
    };
    
    registerSyncCallback(callback);
    return () => unregisterSyncCallback(callback);
  }, [selectedGame, selectedGameIds, registerSyncCallback, unregisterSyncCallback]);

  // Real-time subscription for stat events
  useEffect(() => {
    if (!selectedGame) return;

    const channel = supabase
      .channel('game-stats-updates')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'stat_events',
          filter: `game_id=eq.${selectedGame}`
        },
        () => {
          // Reload all relevant data when any stat event changes
          loadGameStats(selectedGame);
          loadTimestampedEvents(selectedGame);
          loadPeriodScores(selectedGame);
          if (selectedGameIds.length > 0) {
            loadStats();
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [selectedGame, selectedGameIds]);

  const loadStats = async () => {
    const gameIdsToQuery = selectedGameIds;
    
    if (gameIdsToQuery.length === 0) {
      setPlayerStats([]);
      setGoalieStats([]);
      return;
    }

    let gameStats: any[] = [];
    let players: any[] = [];

    // Try to get data from Supabase if online
    if (navigator.onLine) {
      try {
        const { data: gameStatsData } = await supabase
          .from("vw_player_game_stats")
          .select("*")
          .in("game_id", gameIdsToQuery);

        const { data: playersData } = await supabase
          .from("players")
          .select("id, jersey_number, first_name, last_name, is_goalie");

        gameStats = gameStatsData || [];
        players = playersData || [];
      } catch (error) {
        console.log('[loadStats] Query failed, using offline data');
      }
    }

    // If no online data, compute from the saved synced events + queued offline stats
    if (gameStats.length === 0) {
      const { getCachedPlayers } = await import("@/lib/offline");
      
      const cachedPlayers = await getCachedPlayers(team?.id || '');
      if (players.length === 0) players = cachedPlayers;
      
      gameStats = [];
      for (const gameId of gameIdsToQuery) {
        const snapshot = await getOfflineGameSnapshot(gameId);
        const events = [
          ...snapshot.syncedEvents.map(rowToQueuedStat),
          ...snapshot.events
            .filter((e: any) => e.isPending)
            .map((e: any) => ({ playerId: e.player_id, statType: e.stat_type, value: e.value })),
        ];
        
        aggregateStatsByPlayer(events).forEach((totals, playerId) => {
          gameStats.push({ player_id: playerId, game_id: gameId, ...totalsToViewRow(totals) });
        });
      }
    }

    if (gameStats && players) {
      // Create a map of player_id to player data
      const playerMap = new Map(players.map(p => [p.id, p]));
      
      // Aggregate stats by player across selected games
      const playerStatsMap = new Map<string, any>();
      
      gameStats.forEach((gameStat: any) => {
        const playerId = gameStat.player_id;
        if (!playerStatsMap.has(playerId)) {
          // Initialize with zeros and player info
          playerStatsMap.set(playerId, {
            player_id: playerId,
            players: playerMap.get(playerId),
            goals: 0,
            assists: 0,
            shot_on_goal: 0,
            shot_miss: 0,
            post_bar: 0,
            steals: 0,
            turnovers: 0,
            off_turnover: 0,
            blocks: 0,
            ex_drawn: 0,
            five_meter_drawn: 0,
            ex_against: 0,
            saves: 0,
            goals_against: 0,
            five_meter_save: 0,
            five_meter_against: 0,
            five_meter_goal_against: 0,
            five_meter_miss: 0,
            five_meter_taken_made: 0,
            five_meter_taken_miss: 0,
            ejection_shot_made: 0,
            ejection_shot_miss: 0,
            direct_shot_made: 0,
            direct_shot_miss: 0,
            sprint_won: 0,
            sprint_lost: 0,
            five_on_six_blocks: 0,
            five_on_six_steals: 0,
            five_on_six_save: 0,
            five_on_six_goal_against: 0,
            goalie_ex_five_meter: 0,
            games_played: 0
          });
        }
        
        // Add this game's stats to the player's total
        const playerTotal = playerStatsMap.get(playerId);
        // View already includes all 4 goal types in the goals column
        playerTotal.goals += gameStat.goals || 0;
        playerTotal.assists += gameStat.assists || 0;
        playerTotal.shot_on_goal += gameStat.shot_on_goal || 0;
        playerTotal.shot_miss += gameStat.shot_miss || 0;
        playerTotal.post_bar += gameStat.post_bar || 0;
        playerTotal.steals += gameStat.steals || 0;
        playerTotal.turnovers += gameStat.turnovers || 0;
        playerTotal.off_turnover += gameStat.off_turnover || 0;
        playerTotal.blocks += gameStat.blocks || 0;
        playerTotal.ex_drawn += gameStat.ex_five_meter || 0;
        playerTotal.five_meter_drawn += gameStat.earned_five_meter || 0;
        playerTotal.ex_against += gameStat.major_foul_against || 0;
        playerTotal.saves += gameStat.saves || 0;
        playerTotal.goals_against += gameStat.goals_against || 0;
        playerTotal.five_meter_save += gameStat.five_meter_save || 0;
        playerTotal.five_meter_against += gameStat.five_meter_against || 0;
        playerTotal.five_meter_goal_against += gameStat.five_meter_goal_against || 0;
        playerTotal.five_meter_miss += gameStat.five_meter_miss || 0;
        playerTotal.five_meter_taken_made += gameStat.five_meter_taken_made || 0;
        playerTotal.five_meter_taken_miss += gameStat.five_meter_taken_miss || 0;
        playerTotal.ejection_shot_made += gameStat.ejection_shot_made || 0;
        playerTotal.ejection_shot_miss += gameStat.ejection_shot_miss || 0;
        playerTotal.direct_shot_made += gameStat.direct_shot_made || 0;
        playerTotal.direct_shot_miss += gameStat.direct_shot_miss || 0;
        playerTotal.sprint_won += gameStat.sprint_won || 0;
        playerTotal.sprint_lost += gameStat.sprint_lost || 0;
        playerTotal.five_on_six_blocks += gameStat.five_on_six_blocks || 0;
        playerTotal.five_on_six_steals += gameStat.five_on_six_steals || 0;
        playerTotal.five_on_six_save += gameStat.five_on_six_save || 0;
        playerTotal.five_on_six_goal_against += gameStat.five_on_six_goal_against || 0;
        playerTotal.goalie_ex_five_meter += gameStat.goalie_ex_five_meter || 0;
        playerTotal.games_played += 1;
      });

      // Convert map to array and calculate per-game averages
      const allStats = Array.from(playerStatsMap.values()).map(playerTotal => {
        // Calculate per-game averages
        const gp = playerTotal.games_played || 1;
        return {
          ...playerTotal,
          goals_pg: playerTotal.goals / gp,
          assists_pg: playerTotal.assists / gp,
          steals_pg: playerTotal.steals / gp,
          saves_pg: playerTotal.saves / gp,
          blocks_pg: playerTotal.blocks / gp,
          shot_on_goal_pg: playerTotal.shot_on_goal / gp,
        };
      }).sort((a, b) => (b.goals || 0) - (a.goals || 0));

      // Filter by goalie status
      const field = allStats.filter((s) => playedField(s));
      const goalies = allStats.filter((s) => playedGoalie(s));
      
      setPlayerStats(field as DbPlayerSeasonTotals[]);
      setGoalieStats(goalies as DbPlayerSeasonTotals[]);
    }
  };


  const loadGameOpponentStats = async (gameId: string) => {
    let events: any[] = [];
    
    // All stat types that track opponent cap numbers
    const OPPONENT_CAP_STAT_TYPES = [
      "goal_against",
      "five_meter_goal_against", 
      "five_on_six_goal_against",
      "earned_exclusion",
      "earned_five_meter",
      "five_meter_against",
      // Goalie saves and misses
      "save",
      "five_meter_save",
      "five_on_six_save",
      "shot_miss",
      "five_meter_miss",
      "five_on_six_shot_miss",
      // Field blocks
      "field_block",
      "five_on_six_field_block",
    ];
    
    // Try online first
    let loadedOnline = false;
    if (navigator.onLine) {
      try {
        const { data, error } = await supabase
          .from("stat_events")
          .select("stat_type, value")
          .eq("game_id", gameId)
          .in("stat_type", OPPONENT_CAP_STAT_TYPES);
        
        if (!error && data) {
          events = data;
          loadedOnline = true;
        }
      } catch (error) {
        console.log('[loadGameOpponentStats] Using offline data');
      }
    }
    
    const snapshot = await getOfflineGameSnapshot(gameId);
    
    // Offline, or the request failed: use the events saved the last time we were online
    if (!loadedOnline) {
      events = snapshot.syncedEvents.filter((e: any) => OPPONENT_CAP_STAT_TYPES.includes(e.stat_type));
    }
    
    // Add queued stats that are not already among the synced ones
    const pendingOpponentEvents = snapshot.events
      .filter((e: any) => e.isPending && OPPONENT_CAP_STAT_TYPES.includes(e.stat_type))
      .map((e: any) => ({
        stat_type: e.stat_type,
        value: e.value
      }));
    
    const allEvents = [...events, ...pendingOpponentEvents];
    
    // Aggregate by opponent cap number
    const oppMap = new Map<number, any>();
    
    allEvents.forEach((event: any) => {
      const capNumber = event.value?.opponent_cap_number;
      if (!capNumber) return;
      
      if (!oppMap.has(capNumber)) {
        oppMap.set(capNumber, {
          cap_number: capNumber,
          goals: 0,
          saves: 0,
          misses: 0,
          exclusions_drawn: 0,
          five_meter_drawn: 0
        });
      }
      
      const oppStat = oppMap.get(capNumber);
      
      // Count goals scored by opponent
      if (["goal_against", "five_meter_goal_against", "five_on_six_goal_against"].includes(event.stat_type)) {
        oppStat.goals += 1;
      }
      
      // Count saves against opponent
      if (["save", "five_meter_save", "five_on_six_save"].includes(event.stat_type)) {
        oppStat.saves += 1;
      }
      
      // Count field blocks against opponent
      if (["field_block", "five_on_six_field_block"].includes(event.stat_type)) {
        oppStat.saves += 1;
      }
      
      // Count misses by opponent
      if (["shot_miss", "five_meter_miss", "five_on_six_shot_miss"].includes(event.stat_type)) {
        oppStat.misses += 1;
      }
      
      // Count exclusions drawn by opponent (on our players)
      if (event.stat_type === "earned_exclusion") {
        oppStat.exclusions_drawn += 1;
      }
      
      // Count 5m drawn by opponent
      if (["earned_five_meter", "five_meter_against", "five_meter_goal_against"].includes(event.stat_type)) {
        oppStat.five_meter_drawn += 1;
      }
    });
    
    // Sort by total shots (goals + saves + misses) descending
    const sortedStats = Array.from(oppMap.values())
      .map(s => ({
        ...s,
        shots: s.goals + s.saves + s.misses,
        shot_pct: s.goals + s.saves + s.misses > 0 
          ? Math.round((s.goals / (s.goals + s.saves + s.misses)) * 100) 
          : 0
      }))
      .sort((a, b) => b.shots - a.shots);
    setGameOpponentStats(sortedStats);
  };

  const loadGames = async () => {
    if (!team) return;
    
    // Check if offline and has locked game
    if (!navigator.onLine) {
      console.log('[TeamStats loadGames] Offline - checking for locked game');
      const lockedGame = await getLockedOfflineGame();
      
      if (lockedGame && lockedGame.teamId === team.id) {
        console.log('[TeamStats loadGames] Found locked game:', lockedGame.gameName);
        // Load ONLY the cached game
        const cachedGame = await getCachedGame(lockedGame.gameId);
        if (cachedGame) {
          setGames([cachedGame as DbGame]);
          setSelectedGame(lockedGame.gameId);
          // Restore selected games from localStorage
          const stored = localStorage.getItem(`selectedGameIds_${team.id}`);
          if (stored) {
            const parsed = JSON.parse(stored);
            const validGameIds = parsed.filter((id: string) => id === cachedGame.id);
            setSelectedGameIds(validGameIds);
          } else {
            setSelectedGameIds([]);
          }
          return;
        }
      }
      
      // No locked game or cache - show nothing
      console.log('[TeamStats loadGames] No locked game found');
      setGames([]);
      setSelectedGame('');
      setSelectedGameIds([]);
      return;
    }
    
    // Online - load all games normally
    const { data } = await (supabase.from as any)("games")
      .select("*")
      .eq("team_id", team.id)
      .order("date", { ascending: false });
    if (data) {
      setGames(data as DbGame[]);
      
      // Restore selected games from localStorage, filtering to valid game IDs
      const stored = localStorage.getItem(`selectedGameIds_${team.id}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        const validGameIds = parsed.filter((id: string) => 
          data.some((g: DbGame) => g.id === id)
        );
        setSelectedGameIds(validGameIds);
      } else {
        setSelectedGameIds([]);
      }
      
      if (data.length > 0) {
        // Prefer the game currently open on the scoring screen, then any
        // in-progress game, otherwise show the "Select game" placeholder
        const savedGameId = localStorage.getItem('selectedGameId');
        const savedGame = savedGameId
          ? data.find((g: DbGame) => g.id === savedGameId)
          : undefined;
        const inProgressGame = data.find((g: DbGame) => g.status === 'in_progress');
        setSelectedGame(savedGame?.id || inProgressGame?.id || '');
      }
    }
  };

  const loadGameStats = async (gameId: string) => {
    let data: any = null;
    
    // Try Supabase if online
    if (navigator.onLine) {
      try {
        const result = await (supabase.from as any)("vw_player_game_stats")
          .select("*")
          .eq("game_id", gameId);
        if (!result.error) data = result.data;
      } catch (error) {
        console.log('[loadGameStats] Query failed, using offline data only');
      }
    }
    
    // No server totals (offline, or the request failed): rebuild them below from
    // the saved synced events so earlier stats do not disappear
    const usingOfflineCopy = !data;
    if (!data) {
      data = [];
    }
    
    // Load all players - check online status first
    let allPlayers: Array<{
      id: string;
      jersey_number: string;
      first_name: string | null;
      last_name: string | null;
      is_goalie: boolean;
      team_id: string;
    }> = [];
    
    if (navigator.onLine) {
      try {
        const { data: players } = await supabase
          .from("players")
          .select("id, jersey_number, first_name, last_name, is_goalie, team_id")
          .eq("team_id", team?.id);
        allPlayers = players || [];
      } catch (error) {
        console.log('[loadGameStats] Players query failed, using cached');
      }
    }
    
    // If still empty (offline or query failed), use cached players
    if (allPlayers.length === 0) {
      const { getCachedPlayers } = await import("@/lib/offline");
      allPlayers = await getCachedPlayers(team?.id || '');
    }
    
    const playerMap = new Map(allPlayers.map(p => [p.id, p]));
    
    // Queued offline stats for this game, plus (when there are no server totals)
    // the saved synced events, added up per player
    const snapshot = await getOfflineGameSnapshot(gameId);
    const pendingByPlayer = aggregateStatsByPlayer([
      ...(usingOfflineCopy ? snapshot.syncedEvents.map(rowToQueuedStat) : []),
      ...snapshot.events
        .filter((e: any) => e.isPending)
        .map((e: any) => ({ playerId: e.player_id, statType: e.stat_type, value: e.value })),
    ]);
    
    // Merge database stats with pending stats
    const merged = data?.map((dbStat: any) => {
      const pending = pendingByPlayer.get(dbStat.player_id);
      if (!pending) return dbStat;
      
      // Add pending stats to database stats
      return {
        ...dbStat,
        goals: (dbStat.goals || 0) + pending.goals,
        assists: (dbStat.assists || 0) + pending.assists,
        shot_on_goal: (dbStat.shot_on_goal || 0) + pending.shot_on_goal,
        shot_miss: (dbStat.shot_miss || 0) + pending.shot_miss,
        post_bar: (dbStat.post_bar || 0) + pending.post_bar,
        steals: (dbStat.steals || 0) + pending.steals,
        turnovers: (dbStat.turnovers || 0) + pending.turnovers,
        off_turnover: (dbStat.off_turnover || 0) + pending.off_turnover,
        blocks: (dbStat.blocks || 0) + pending.blocks,
        saves: (dbStat.saves || 0) + pending.saves,
        goals_against: (dbStat.goals_against || 0) + pending.goals_against + pending.five_meter_goal_against + pending.five_on_six_goal_against,
        five_meter_save: (dbStat.five_meter_save || 0) + pending.five_meter_save,
        five_meter_against: (dbStat.five_meter_against || 0) + pending.five_meter_against,
        five_meter_goal_against: (dbStat.five_meter_goal_against || 0) + pending.five_meter_goal_against,
        five_meter_miss: (dbStat.five_meter_miss || 0) + pending.five_meter_miss,
        five_meter_taken_made: (dbStat.five_meter_taken_made || 0) + pending.five_meter_taken_made,
        five_meter_taken_miss: (dbStat.five_meter_taken_miss || 0) + pending.five_meter_taken_miss,
        ejection_shot_made: (dbStat.ejection_shot_made || 0) + pending.ejection_shot_made,
        ejection_shot_miss: (dbStat.ejection_shot_miss || 0) + pending.ejection_shot_miss,
        direct_shot_made: (dbStat.direct_shot_made || 0) + pending.direct_shot_made,
        direct_shot_miss: (dbStat.direct_shot_miss || 0) + pending.direct_shot_miss,
        sprint_won: (dbStat.sprint_won || 0) + pending.sprint_won,
        sprint_lost: (dbStat.sprint_lost || 0) + pending.sprint_lost,
        five_on_six_blocks: (dbStat.five_on_six_blocks || 0) + pending.five_on_six_blocks,
        five_on_six_steals: (dbStat.five_on_six_steals || 0) + pending.five_on_six_steals,
        five_on_six_save: (dbStat.five_on_six_save || 0) + pending.five_on_six_save,
        five_on_six_goal_against: (dbStat.five_on_six_goal_against || 0) + pending.five_on_six_goal_against,
        goalie_ex_five_meter: (dbStat.goalie_ex_five_meter || 0) + pending.goalie_ex_five_meter,
        ex_five_meter: (dbStat.ex_five_meter || 0) + pending.ex_five_meter,
        earned_five_meter: (dbStat.earned_five_meter || 0) + pending.earned_five_meter,
        major_foul_against: (dbStat.major_foul_against || 0) + pending.major_foul_against,
        hasPendingStats: pending.hasPending
      };
    }) || [];
    
    // Add pending-only players (players not in database yet)
    const dbPlayerIds = new Set(merged.map(s => s.player_id));
    pendingByPlayer.forEach((pendingStats, playerId) => {
      if (!dbPlayerIds.has(playerId)) {
        const player = playerMap.get(playerId);
        if (player) {
          merged.push({
            player_id: playerId,
            game_id: gameId,
            jersey_number: player.jersey_number,
            first_name: player.first_name,
            last_name: player.last_name,
            is_goalie: player.is_goalie,
            team_id: player.team_id,
            goals: pendingStats.goals,
            assists: pendingStats.assists,
            steals: pendingStats.steals,
            turnovers: pendingStats.turnovers,
            blocks: pendingStats.blocks,
            saves: totalsToViewRow(pendingStats).saves,
            goals_against: totalsToViewRow(pendingStats).goals_against,
            shot_on_goal: pendingStats.shot_on_goal,
            shot_miss: pendingStats.shot_miss,
            post_bar: pendingStats.post_bar,
            off_turnover: pendingStats.off_turnover,
            major_foul_against: pendingStats.major_foul_against,
            ex_five_meter: pendingStats.ex_five_meter,
            earned_five_meter: pendingStats.earned_five_meter,
            five_meter_taken_made: pendingStats.five_meter_taken_made,
            five_meter_taken_miss: pendingStats.five_meter_taken_miss,
            five_meter_save: pendingStats.five_meter_save,
            five_meter_miss: pendingStats.five_meter_miss,
            five_meter_against: pendingStats.five_meter_against,
            five_meter_goal_against: pendingStats.five_meter_goal_against,
            goalie_ex_five_meter: pendingStats.goalie_ex_five_meter,
            sprint_won: pendingStats.sprint_won,
            sprint_lost: pendingStats.sprint_lost,
            ejection_shot_made: pendingStats.ejection_shot_made,
            ejection_shot_miss: pendingStats.ejection_shot_miss,
            direct_shot_made: pendingStats.direct_shot_made,
            direct_shot_miss: pendingStats.direct_shot_miss,
            five_on_six_blocks: pendingStats.five_on_six_blocks,
            five_on_six_steals: pendingStats.five_on_six_steals,
            five_on_six_save: pendingStats.five_on_six_save,
            five_on_six_goal_against: pendingStats.five_on_six_goal_against,
            hasPendingStats: pendingStats.hasPending
          });
        }
      }
    });
    
    // Players with no stats are now intentionally excluded from the Game Stats table
    
    // Sort numerically: numeric part first, then letter suffix
    const sorted = merged.sort((a: any, b: any) => {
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
    
    setGameStats(sorted as PlayerGameStats[]);
    
    // Load cap overrides for this game
    if (navigator.onLine) {
      try {
        const { data: overrides } = await supabase
          .from('game_cap_overrides')
          .select('player_id, original_jersey_number, temporary_jersey_number')
          .eq('game_id', gameId);
        
        setCapOverridesForGame(overrides || []);
      } catch (error) {
        console.error('[loadGameStats] Error loading cap overrides:', error);
        setCapOverridesForGame([]);
      }
    } else {
      setCapOverridesForGame([]);
    }
  };

  const loadPeriodScores = async (gameId: string) => {
    let data: any = null;
    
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
    
    // No online data: add up the saved synced events plus the queued ones
    if (!data || data.length === 0) {
      const snapshot = await getOfflineGameSnapshot(gameId);
      const periodScores = computeCumulativePeriodScores(snapshot.periods, snapshot.events).map((score) => ({
        period_id: score.period_id,
        team_score: score.team_score,
        opponent_score: score.opponent_score,
        periods: { period_number: score.period_number }
      }));
      
      setPeriodScores(periodScores);
      return;
    }
    
    // Use online data
    const scores = data.map((item: any) => ({
      period_id: item.period_id,
      team_score: item.team_score,
      opponent_score: item.opponent_score,
      periods: { period_number: item.period_number }
    }));
    
    setPeriodScores(scores);
  };

  const loadTimestampedEvents = async (gameId: string) => {
    let events: any[] = [];
    let eventsLoadedOnline = false;
    let timeoutsLoadedOnline = false;
    const LOG_STAT_TYPES = [
      "goal", "ejection_shot_made", "five_meter_taken_made", "direct_shot_made",
      "earned_exclusion", "earned_five_meter",
      "five_meter_against", "major_foul_against", "double_exclusion", "goalie_ex_five_meter",
      "goal_against", "five_meter_goal_against", "five_on_six_goal_against",
      "misconduct", "brutality"
    ];
    
    if (navigator.onLine) {
      try {
        const { data, error } = await (supabase.from as any)("stat_events")
          .select(`
            id,
            stat_type,
            game_clock_seconds,
            created_at,
            period_id,
            value,
            periods!inner (
              period_number
            ),
            players!inner (
              jersey_number,
              first_name,
              last_name
            )
          `)
          .eq("game_id", gameId)
          .in("stat_type", [
            // Offensive time-tracked stats
            "goal",
            "ejection_shot_made",
            "five_meter_taken_made",
            "direct_shot_made",
            "earned_exclusion",
            "earned_five_meter",
            // Defensive time-tracked stats
            "five_meter_against",
            "major_foul_against",
            "double_exclusion",
            "goalie_ex_five_meter",
            // Goalie time-tracked stats
            "goal_against",
            "five_meter_goal_against",
            "five_on_six_goal_against",
            "misconduct",
            "brutality"
          ])
          .gt("game_clock_seconds", 0);
        
        if (!error && data) {
          events = data;
          eventsLoadedOnline = true;
          // Keep the offline copy current for the next time the connection drops
          refreshGameEventCacheInBackground(gameId);
        }
      } catch (error) {
        console.log('[loadTimestampedEvents] Using offline events');
      }
    }
    
    // Load timeouts from database
    let timeouts: any[] = [];
    if (navigator.onLine) {
      try {
        const { data: timeoutData, error: timeoutError } = await (supabase.from as any)("timeouts")
          .select(`
            id,
            team_type,
            timeout_type,
            game_clock_seconds,
            created_at,
            period_id,
            periods!inner (
              period_number
            )
          `)
          .eq("game_id", gameId)
          .gt("game_clock_seconds", 0);
        
        if (!timeoutError && timeoutData) {
          timeoutsLoadedOnline = true;
          timeouts = timeoutData.map((timeout: any) => ({
            ...timeout,
            stat_type: 'timeout',
            isTimeout: true
          }));
        }
      } catch (error) {
        console.log('[loadTimestampedEvents] Error loading timeouts, using offline data');
      }
    }
    
    // Load pending stats and convert to event format
    const { getPendingStats, getCachedPlayers, getCachedPeriods } = await import("@/lib/offline");
    const pendingStats = await getPendingStats();
    
    // Try to load players and periods, fallback to cached if offline
    let allPlayers: any[] = [];
    let allPeriods: any[] = [];
    
    try {
      if (navigator.onLine) {
        const { data: players } = await supabase.from("players").select("*");
        const { data: periods } = await supabase.from("periods").select("*").eq("game_id", gameId);
        allPlayers = players || [];
        allPeriods = periods || [];
      }
    } catch (error) {
      console.log('[loadTimestampedEvents] Using cached players/periods');
    }
    
    // If still empty, use cached data
    if (allPlayers.length === 0) {
      allPlayers = await getCachedPlayers(team?.id || '');
    }
    if (allPeriods.length === 0) {
      allPeriods = await getCachedPeriods(gameId);
    }
    
    // Offline, or a request failed: use the events and timeouts saved the last
    // time we were online, so earlier goals and timeouts stay in the log
    if (!eventsLoadedOnline || !timeoutsLoadedOnline) {
      const snapshot = await getOfflineGameSnapshot(gameId);
      
      if (!eventsLoadedOnline) {
        events = snapshot.syncedEvents
          .filter((e: any) => e.game_clock_seconds > 0 && LOG_STAT_TYPES.includes(e.stat_type) && e.periods)
          .map((e: any) => {
            const player = allPlayers?.find(p => p.id === e.player_id);
            return {
              ...e,
              players: {
                jersey_number: player?.jersey_number ?? "?",
                first_name: player?.first_name ?? null,
                last_name: player?.last_name ?? null,
              },
            };
          });
      }
      
      if (!timeoutsLoadedOnline) {
        timeouts = snapshot.syncedTimeouts
          .filter((t: any) => t.game_clock_seconds > 0 && t.periods)
          .map((t: any) => ({ ...t, stat_type: 'timeout', isTimeout: true }));
      }
    }
    
    // Convert pending stats to event format for THIS game
    const pendingEvents = pendingStats
      .filter(ps => ps.gameId === gameId && ps.gameClockSeconds > 0)
      .filter(ps => [
        "goal", "ejection_shot_made", "five_meter_taken_made", "direct_shot_made",
        "earned_exclusion", "earned_five_meter", "five_meter_against", 
        "major_foul_against", "double_exclusion", "goalie_ex_five_meter", "goal_against",
        "five_meter_goal_against", "five_on_six_goal_against"
      ].includes(ps.statType))
      .map((ps): any => {
        const player = allPlayers?.find(p => p.id === ps.playerId);
        const period = allPeriods?.find(p => p.id === ps.periodId);
        
        return {
          id: `pending-${ps.id}`,
          stat_type: ps.statType,
          game_clock_seconds: ps.gameClockSeconds,
          created_at: new Date(ps.timestamp).toISOString(),
          period_id: ps.periodId,
          value: ps.value,
          periods: period ? { period_number: period.period_number } : null,
          players: player ? {
            jersey_number: player.jersey_number,
            last_name: player.last_name,
            first_name: player.first_name
          } : null,
          isPending: true
        };
      })
      .filter(e => e.players && e.periods);
    
    // Load pending timeouts from offline queue
    const { getPendingTimeouts } = await import("@/lib/offline");
    const pendingTimeouts = await getPendingTimeouts();

    // Convert pending timeouts to event format for THIS game
    const pendingTimeoutEvents = pendingTimeouts
      .filter(pt => pt.gameId === gameId && pt.gameClockSeconds > 0)
      .map((pt): any => {
        const period = allPeriods?.find(p => p.id === pt.periodId);
        
        return {
          id: `pending-timeout-${pt.id}`,
          stat_type: 'timeout',
          isTimeout: true,
          team_type: pt.teamType,
          timeout_type: pt.timeoutType,
          game_clock_seconds: pt.gameClockSeconds,
          created_at: new Date(pt.timestamp).toISOString(),
          period_id: pt.periodId,
          periods: period ? { period_number: period.period_number } : null,
          isPending: true
        };
      })
      .filter(e => e.periods);
    
    // Merge synced and pending events, deduplicating by player, stat type, time, and period
    // This prevents double-counting when an event has been synced but is still in pending queue
    const allEvents = [...events, ...timeouts];
    
    for (const pendingEvent of pendingEvents) {
      const pendingUid = pendingEvent.value?.__offline_uid;
      const isDuplicate = events.some((syncedEvent: any) => 
        (pendingUid && syncedEvent.value?.__offline_uid === pendingUid) ||
        syncedEvent.players?.jersey_number === pendingEvent.players?.jersey_number &&
        syncedEvent.stat_type === pendingEvent.stat_type &&
        syncedEvent.game_clock_seconds === pendingEvent.game_clock_seconds &&
        syncedEvent.periods?.period_number === pendingEvent.periods?.period_number
      );
      
      if (!isDuplicate) {
        allEvents.push(pendingEvent);
      }
    }
    
    // Add pending timeouts with deduplication
    for (const pendingTimeout of pendingTimeoutEvents) {
      const isDuplicate = allEvents.some((e: any) => 
        e.isTimeout &&
        e.team_type === pendingTimeout.team_type &&
        e.timeout_type === pendingTimeout.timeout_type &&
        e.game_clock_seconds === pendingTimeout.game_clock_seconds &&
        e.periods?.period_number === pendingTimeout.periods?.period_number
      );
      
      if (!isDuplicate) {
        allEvents.push(pendingTimeout);
      }
    }
    
    if (allEvents.length > 0) {
      // Sort by: period descending, then clock ascending within period
      const sorted = allEvents.sort((a: any, b: any) => {
        const periodDiff = b.periods.period_number - a.periods.period_number;
        if (periodDiff !== 0) return periodDiff;
        return a.game_clock_seconds - b.game_clock_seconds;
      });
      
      setTimestampedEvents(sorted);
    }
  };

  const calculateEventScores = (events: any[]) => {
    // Sort events chronologically (oldest first) for calculation
    // In countdown clock: higher game_clock_seconds = earlier event
    const chronological = [...events].sort((a: any, b: any) => {
      const periodDiff = a.periods.period_number - b.periods.period_number;
      if (periodDiff !== 0) return periodDiff;
      return b.game_clock_seconds - a.game_clock_seconds;
    });
    
    let teamScore = 0;
    let oppScore = 0;
    
    // Process events and attach scores
    return chronological.map((event: any) => {
      // Increment score based on stat type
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
        scoreAfter: `${teamScore}-${oppScore}`,
        isPending: event.isPending || false
      };
    }).reverse(); // Reverse back to most recent first for display
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const getPeriodLabel = (num: number) => {
    if (num <= 4) return `Q${num}`;
    return `OT${num - 4}`;
  };

  const getStatLabel = (type: string, value?: any) => {
    // Handle double exclusion with opponent cap number
    if (type === 'double_exclusion') {
      const oppCap = value?.opponent_cap_number;
      return oppCap ? `Double Exclusion (vs #${oppCap})` : 'Double Exclusion';
    }

    const labels: Record<string, string> = {
      goal: "Goal",
      ejection_shot_made: "6v5 Goal",
      five_meter_taken_made: "5M Goal",
      direct_shot_made: "Direct Shot",
      earned_exclusion: "Exclusion Drawn",
      earned_five_meter: "5M Drawn",
      five_meter_against: "5M Against",
      major_foul_against: "Exclusion",
      goalie_ex_five_meter: "Ex/5M",
      goal_against: "Goal Against",
      five_meter_goal_against: "5M Goal Against",
      five_on_six_goal_against: "5v6 Goal Against",
      misconduct: "Misconduct",
      brutality: "Brutality",
      timeout_full: "Full Timeout",
      timeout_thirty: ":30 Timeout",
    };
    return labels[type] || type;
  };

  const getCurrentScore = () => {
    if (periodScores.length === 0 && timestampedEvents.length === 0) return null;
    
    // Calculate directly from all timestamped events to avoid double-counting
    const teamGoals = timestampedEvents.filter((e: any) => 
      ['goal', 'ejection_shot_made', 'five_meter_taken_made', 'direct_shot_made'].includes(e.stat_type)
    ).length;
    
    const oppGoals = timestampedEvents.filter((e: any) => 
      ['goal_against', 'five_meter_goal_against', 'five_on_six_goal_against'].includes(e.stat_type)
    ).length;
    
    const hasPending = timestampedEvents.some((e: any) => e.isPending);
    
    return { 
      teamTotal: teamGoals, 
      oppTotal: oppGoals,
      hasPending
    };
  };

  const getQuarterDeltas = () => {
    return periodScores.map((ps: any, idx: number) => {
      const prevTeamScore = idx > 0 ? periodScores[idx - 1].team_score : 0;
      const prevOppScore = idx > 0 ? periodScores[idx - 1].opponent_score : 0;
      
      return {
        period: ps.periods.period_number,
        teamDelta: ps.team_score - prevTeamScore,
        oppDelta: ps.opponent_score - prevOppScore,
        teamCumulative: ps.team_score,
        oppCumulative: ps.opponent_score,
      };
    });
  };

  const getTotalGoals = (stat: PlayerGameStats) => {
    // View already includes all 4 goal types in the goals column
    return stat.goals || 0;
  };

  // Stat categories configuration for leaderboard
  const leaderboardStats = [
    { value: "goals_pg", label: "Goals per Game", format: (v: number) => v.toFixed(2), isGoalie: false },
    { value: "goals", label: "Total Goals", format: (v: number) => v.toString(), isGoalie: false },
    { value: "assists_pg", label: "Assists per Game", format: (v: number) => v.toFixed(2), isGoalie: false },
    { value: "assists", label: "Total Assists", format: (v: number) => v.toString(), isGoalie: false },
    { value: "steals_pg", label: "Steals per Game", format: (v: number) => v.toFixed(2), isGoalie: false },
    { value: "steals", label: "Total Steals", format: (v: number) => v.toString(), isGoalie: false },
    { value: "blocks_pg", label: "Blocks per Game", format: (v: number) => v.toFixed(2), isGoalie: false },
    { value: "blocks", label: "Total Blocks", format: (v: number) => v.toString(), isGoalie: false },
    { value: "saves_pg", label: "Saves per Game (Goalies)", format: (v: number) => v.toFixed(2), isGoalie: true },
    { value: "saves", label: "Total Saves (Goalies)", format: (v: number) => v.toString(), isGoalie: true },
  ];


  // Get leaders for a selected stat
  const getLeadersForStat = (statKey: string) => {
    const statConfig = leaderboardStats.find(s => s.value === statKey);
    const isGoalieStat = statConfig?.isGoalie ?? false;
    const statPool = isGoalieStat ? goalieStats : playerStats;
    
    return statPool
      .filter(s => ((s as any)[statKey] || 0) > 0)
      .sort((a, b) => ((b as any)[statKey] || 0) - ((a as any)[statKey] || 0))
      .slice(0, 5);
  };


  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      <div className="bg-card border-b p-4 flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate("/app")}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h1 className="text-xl font-bold">Team Statistics</h1>
      </div>

      <div className="p-4">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-5">
            <TabsTrigger value="game">Game Stats</TabsTrigger>
            <TabsTrigger value="goalies">Goalies</TabsTrigger>
            <TabsTrigger value="quarter">Quarter Analysis</TabsTrigger>
            <TabsTrigger value="leaders">Leaders</TabsTrigger>
            <TabsTrigger value="season">Season Stats</TabsTrigger>
          </TabsList>

          <TabsContent value="season" className="space-y-4">
            {!isOnline ? (
              <Card className="p-8 text-center">
                <div className="flex flex-col items-center gap-4">
                  <WifiOff className="h-12 w-12 text-muted-foreground" />
                  <div>
                    <h3 className="text-lg font-semibold mb-2">Online Connection Required</h3>
                    <p className="text-muted-foreground">
                      This analytics tab requires an internet connection.
                    </p>
                  </div>
                </div>
              </Card>
            ) : (
              <>
                {/* Game Filter */}
                <GameFilterSelector 
                  games={games}
                  selectedGameIds={selectedGameIds}
                  onSelectionChange={setSelectedGameIds}
                />

                <UnsyncedExportWarning gameIds={selectedGameIds} />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm text-muted-foreground">
                    Viewing stats for {selectedGameIds.length} game{selectedGameIds.length !== 1 ? 's' : ''}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button onClick={() => setShowSeasonExportDialog(true)} disabled={selectedGameIds.length === 0}>
                      <Download className="h-4 w-4 mr-2" />
                      Export FLUX PDF
                    </Button>
                    {isCollegeTeam && (
                      <Button
                        variant="secondary"
                        onClick={() => setShowSeasonSheetDialog(true)}
                        disabled={selectedGameIds.length === 0}
                      >
                        <FileSpreadsheet className="h-4 w-4 mr-2" />
                        CCCAA Stat Sheet
                      </Button>
                    )}
                  </div>

                </div>

                {/* Special Situations Section */}
                <SpecialSituationsRings key={selectedGameIds.join(',')} gameIds={selectedGameIds} />

                {/* Goals by Phase */}
                {showGoalsByPhase && <GoalsByPhaseCard gameIds={selectedGameIds} />}
                
                <div className="space-y-6">
              {/* Field Players */}
              <div>
                <h3 className="text-lg font-semibold mb-3">Field Players</h3>
                <div className="w-full overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12">#</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead className="text-center bg-primary/5" colSpan={8}>OFFENSE</TableHead>
                        <TableHead className="text-center bg-secondary/5" colSpan={5}>DEFENSE</TableHead>
                        <TableHead className="text-center" colSpan={2}>OTHER</TableHead>
                      </TableRow>
                      <TableRow>
                        <TableHead className="w-12"></TableHead>
                        <TableHead></TableHead>
                        <TableHead className="text-center bg-primary/5">G</TableHead>
                        <TableHead className="text-center">Shots</TableHead>
                        <TableHead className="text-center bg-primary/5">A</TableHead>
                        <TableHead className="text-center">5M Made</TableHead>
                        <TableHead className="text-center bg-primary/5">5M Miss</TableHead>
                        <TableHead className="text-center">5M%</TableHead>
                        <TableHead className="text-center bg-primary/5">Ex Drawn</TableHead>
                        <TableHead className="text-center">5M↑</TableHead>
                        <TableHead className="text-center bg-secondary/5">ST</TableHead>
                        <TableHead className="text-center">B</TableHead>
                        <TableHead className="text-center bg-secondary/5">Excluded</TableHead>
                        <TableHead className="text-center">5M Ag</TableHead>
                        <TableHead className="text-center bg-secondary/5">Off TO</TableHead>
                        <TableHead className="text-center">TO</TableHead>
                        <TableHead className="text-center bg-muted/30">Goal %</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {playerStats.map((stat) => {
                        const shots = (stat.goals || 0) + (stat.shot_miss || 0) + (stat.post_bar || 0);
                        const goalPercent = shots > 0 ? ((stat.goals || 0) / shots * 100).toFixed(1) : "0.0";
                        const exDrawn = (stat.ex_drawn || 0);
                        const fiveMDrawn = (stat.five_meter_drawn || 0);
                        const fiveMeterTotal = (stat.five_meter_taken_made || 0) + (stat.five_meter_taken_miss || 0);
                        const fiveMeterPct = fiveMeterTotal > 0 ? 
                          (((stat.five_meter_taken_made || 0) / fiveMeterTotal) * 100).toFixed(1) : "0.0";
                        
                        return (
                          <TableRow key={stat.player_id}>
                            <TableCell className="font-bold text-primary">#{stat.players?.jersey_number}</TableCell>
                            <TableCell>{stat.players?.first_name} {stat.players?.last_name}</TableCell>
                            <TableCell className="text-center bg-primary/5">{stat.goals || 0}</TableCell>
                            <TableCell className="text-center">{shots}</TableCell>
                            <TableCell className="text-center bg-primary/5">{stat.assists || 0}</TableCell>
                            <TableCell className="text-center">{stat.five_meter_taken_made || 0}</TableCell>
                            <TableCell className="text-center bg-primary/5">{stat.five_meter_taken_miss || 0}</TableCell>
                            <TableCell className="text-center">{fiveMeterPct}%</TableCell>
                            <TableCell className="text-center bg-primary/5">{exDrawn}</TableCell>
                            <TableCell className="text-center">{fiveMDrawn}</TableCell>
                            <TableCell className="text-center bg-secondary/5">{stat.steals || 0}</TableCell>
                            <TableCell className="text-center">{(stat.blocks || 0) + (stat.five_on_six_blocks || 0)}</TableCell>
                            <TableCell className="text-center bg-secondary/5">{stat.ex_against || 0}</TableCell>
                            <TableCell className="text-center">{stat.five_meter_against || 0}</TableCell>
                            <TableCell className="text-center bg-secondary/5">{stat.off_turnover || 0}</TableCell>
                            <TableCell className="text-center">{stat.turnovers || 0}</TableCell>
                            <TableCell className="text-center bg-muted/30">{goalPercent}%</TableCell>
                          </TableRow>
                        );
                      })}
                      {/* Totals Row */}
                      <TableRow className="bg-muted font-semibold">
                        <TableCell colSpan={2}>FIELD TOTAL:</TableCell>
                        <TableCell className="text-center bg-primary/5">
                          {playerStats.reduce((sum, s) => sum + (s.goals || 0), 0)}
                        </TableCell>
                        <TableCell className="text-center">
                          {playerStats.reduce((sum, s) => sum + (s.goals || 0) + (s.shot_miss || 0) + (s.post_bar || 0), 0)}
                        </TableCell>
                        <TableCell className="text-center bg-primary/5">
                          {playerStats.reduce((sum, s) => sum + (s.assists || 0), 0)}
                        </TableCell>
                        <TableCell className="text-center">
                          {playerStats.reduce((sum, s) => sum + (s.five_meter_taken_made || 0), 0)}
                        </TableCell>
                        <TableCell className="text-center bg-primary/5">
                          {playerStats.reduce((sum, s) => sum + (s.five_meter_taken_miss || 0), 0)}
                        </TableCell>
                        <TableCell className="text-center">
                          {(() => {
                            const totalMade = playerStats.reduce((sum, s) => sum + (s.five_meter_taken_made || 0), 0);
                            const totalAttempts = playerStats.reduce((sum, s) => sum + (s.five_meter_taken_made || 0) + (s.five_meter_taken_miss || 0), 0);
                            return totalAttempts > 0 ? ((totalMade / totalAttempts) * 100).toFixed(1) : "0.0";
                          })()}%
                        </TableCell>
                        <TableCell className="text-center bg-primary/5">
                          {playerStats.reduce((sum, s) => sum + (s.ex_drawn || 0), 0)}
                        </TableCell>
                        <TableCell className="text-center">
                          {playerStats.reduce((sum, s) => sum + (s.five_meter_drawn || 0), 0)}
                        </TableCell>
                        <TableCell className="text-center bg-secondary/5">
                          {playerStats.reduce((sum, s) => sum + (s.steals || 0), 0)}
                        </TableCell>
                        <TableCell className="text-center">
                          {playerStats.reduce((sum, s) => sum + (s.blocks || 0) + (s.five_on_six_blocks || 0), 0)}
                        </TableCell>
                        <TableCell className="text-center bg-secondary/5">
                          {playerStats.reduce((sum, s) => sum + (s.ex_against || 0), 0)}
                        </TableCell>
                        <TableCell className="text-center">
                          {playerStats.reduce((sum, s) => sum + (s.five_meter_against || 0), 0)}
                        </TableCell>
                        <TableCell className="text-center bg-secondary/5">
                          {playerStats.reduce((sum, s) => sum + (s.off_turnover || 0), 0)}
                        </TableCell>
                        <TableCell className="text-center">
                          {playerStats.reduce((sum, s) => sum + (s.turnovers || 0), 0)}
                        </TableCell>
                        <TableCell className="text-center bg-muted/30">
                          {(() => {
                            const totalGoals = playerStats.reduce((sum, s) => sum + (s.goals || 0), 0);
                            const totalShots = playerStats.reduce((sum, s) => sum + (s.goals || 0) + (s.shot_miss || 0) + (s.post_bar || 0), 0);
                            return totalShots > 0 ? ((totalGoals / totalShots) * 100).toFixed(1) : "0.0";
                          })()}%
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Goalies */}
              <div>
                <h3 className="text-lg font-semibold mb-3">Goalies</h3>
                <div className="w-full overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12">#</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead className="text-center">Shots</TableHead>
                        <TableHead className="text-center">Sv</TableHead>
                        <TableHead className="text-center">GA</TableHead>
                        <TableHead className="text-center">A</TableHead>
                        <TableHead className="text-center">ST</TableHead>
                        <TableHead className="text-center">TO</TableHead>
                        <TableHead className="text-center">Against</TableHead>
                        <TableHead className="text-center">G</TableHead>
                        <TableHead className="text-center">Shot Block</TableHead>
                        <TableHead className="text-center">Save %</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {goalieStats.map((stat) => {
                        const totalSaves = (stat.saves || 0) + (stat.five_meter_save || 0) + (stat.five_on_six_save || 0);
                        const totalGA = (stat.goals_against || 0) + (stat.five_meter_goal_against || 0) + (stat.five_on_six_goal_against || 0);
                        const totalShots = totalSaves + totalGA;
                        const savePercent = totalShots > 0
                          ? ((totalSaves / totalShots) * 100).toFixed(1)
                          : "0.0";
                        
                        return (
                          <TableRow key={stat.player_id}>
                            <TableCell className="font-bold text-primary">#{stat.players?.jersey_number}</TableCell>
                            <TableCell>{stat.players?.first_name} {stat.players?.last_name}</TableCell>
                            <TableCell className="text-center">{totalShots}</TableCell>
                            <TableCell className="text-center">{totalSaves}</TableCell>
                            <TableCell className="text-center">{totalGA}</TableCell>
                            <TableCell className="text-center">{stat.assists || 0}</TableCell>
                            <TableCell className="text-center">{stat.steals || 0}</TableCell>
                            <TableCell className="text-center">{stat.turnovers || 0}</TableCell>
                            <TableCell className="text-center">{stat.ex_against || 0}</TableCell>
                            <TableCell className="text-center">{stat.goals || 0}</TableCell>
                            <TableCell className="text-center">{(stat.blocks || 0) + (stat.five_on_six_blocks || 0)}</TableCell>
                            <TableCell className="text-center">{savePercent}%</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>
              </>
            )}
          </TabsContent>

          <TabsContent value="game" className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <Select value={selectedGame} onValueChange={setSelectedGame}>
                <SelectTrigger className="w-full sm:w-[300px]">
                  <SelectValue placeholder="Select game" />
                </SelectTrigger>
                <SelectContent>
                  {games.map((game) => (
                    <SelectItem key={game.id} value={game.id}>
                      vs {game.opponent} - {parseLocalDate(game.date).toLocaleDateString()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button onClick={() => setShowExportDialog(true)} disabled={!selectedGame}>
                <Download className="h-4 w-4 mr-2" />
                Export FLUX PDF
              </Button>
              {isCollegeTeam && (
                <Button onClick={() => setShowGameSheetDialog(true)} disabled={!selectedGame} variant="secondary">
                  <FileSpreadsheet className="h-4 w-4 mr-2" />
                  CCCAA Stat Sheet
                </Button>
              )}
              <ExportStatSheetDialog
                open={showGameSheetDialog}
                onOpenChange={setShowGameSheetDialog}
                gameId={selectedGame}
                game={games.find(g => g.id === selectedGame)}
                teamName={team?.name || ""}
              />

              <ExportGamePdfDialog
                open={showExportDialog}
                onOpenChange={setShowExportDialog}
                gameId={selectedGame}
                game={games.find(g => g.id === selectedGame)}
                teamName={team?.name || ""}
              />
            </div>

            <UnsyncedExportWarning gameId={selectedGame} />

            {!selectedGame && games.length > 0 && (
              <Card className="p-8 text-center">
                <p className="text-muted-foreground text-lg">
                  Please select a game from the dropdown above to view stats
                </p>
              </Card>
            )}

            {selectedGame && (
              <>
                {/* Final Score Display */}
                {getCurrentScore() && (
                  <Card className="p-4 md:p-6 bg-gradient-to-br from-primary/5 to-primary/10">
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div className="text-center md:text-left">
                  <div className="text-sm font-medium text-muted-foreground mb-1">
                    Final Score{getCurrentScore()?.hasPending ? ' (+pending)' : ''}
                  </div>
                  <div className="text-4xl font-bold text-primary">
                    {getCurrentScore()!.teamTotal} - {getCurrentScore()!.oppTotal}
                  </div>
                </div>
                      <div className="flex flex-col md:flex-row gap-4 md:gap-8">
                        {/* Cumulative Scores */}
                        <div className="text-center md:text-right">
                          <div className="text-sm font-medium text-muted-foreground mb-2">By Quarter</div>
                          <div className="text-sm space-y-1">
                            {getQuarterDeltas().map((qd, idx) => (
                              <div key={idx} className="flex justify-center md:justify-end gap-2">
                                <span className="font-medium">{getPeriodLabel(qd.period)}:</span>
                                <span>{qd.teamCumulative}-{qd.oppCumulative}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                        
                        {/* Goals Scored in Quarter (Delta) */}
                        <div className="text-center md:text-right">
                          <div className="text-sm font-medium text-muted-foreground mb-2">Scored in Quarter</div>
                          <div className="text-sm space-y-1">
                            {getQuarterDeltas().map((qd, idx) => (
                              <div key={idx} className="flex justify-center md:justify-end gap-2">
                                <span className="font-medium">{getPeriodLabel(qd.period)}:</span>
                                <span>{qd.teamDelta}-{qd.oppDelta}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Our Shooters */}
                        {(() => {
                          const ourShooters = gameStats
                            .filter((s: any) => playedField(s))
                            .map((s: any) => {
                              const goals = s.goals || 0;
                              const misses =
                                (s.shot_miss || 0) +
                                (s.ejection_shot_miss || 0) +
                                (s.five_meter_taken_miss || 0) +
                                (s.direct_shot_miss || 0);
                              const shots = goals + misses;
                              const shot_pct = shots > 0 ? Math.round((goals / shots) * 100) : 0;
                              return {
                                cap_number: s.jersey_number,
                                shots,
                                goals,
                                shot_pct,
                              };
                            })
                            .filter((s: any) => s.shots > 0)
                            .sort((a: any, b: any) => b.shots - a.shots)
                            .slice(0, 5);

                          if (ourShooters.length === 0) return null;
                          return (
                            <div className="text-center md:text-right">
                              <div className="text-sm font-medium text-muted-foreground mb-1">Our Shooters</div>
                              <div className="text-sm">
                                <div className="flex justify-center md:justify-end gap-3 mb-2 font-medium text-muted-foreground text-xs">
                                  <span className="w-10 text-left">#</span>
                                  <span className="w-12 text-center">Shots</span>
                                  <span className="w-12 text-center">Goals</span>
                                  <span className="w-12 text-center">Shot%</span>
                                </div>
                                <div className="space-y-1">
                                  {ourShooters.map((s: any) => (
                                    <div key={s.cap_number} className="flex justify-center md:justify-end gap-3">
                                      <span className="w-10 text-left font-bold text-primary">#{s.cap_number}</span>
                                      <span className="w-12 text-center">{s.shots}</span>
                                      <span className="w-12 text-center">{s.goals}</span>
                                      <span className="w-12 text-center text-muted-foreground">{s.shot_pct}%</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>
                          );
                        })()}

                        {/* Opponent Leaders */}
                        {gameOpponentStats.length > 0 && (
                          <div className="text-center md:text-right">
                            <div className="text-sm font-medium text-muted-foreground mb-1">Opponent Shooters</div>
                            <div className="text-sm">
                              {/* Header Row */}
                              <div className="flex justify-center md:justify-end gap-3 mb-2 font-medium text-muted-foreground text-xs">
                                <span className="w-10 text-left">#</span>
                                <span className="w-12 text-center">Shots</span>
                                <span className="w-12 text-center">Goals</span>
                                <span className="w-12 text-center">Shot%</span>
                              </div>
                              {/* Data Rows */}
                              <div className="space-y-1">
                                {gameOpponentStats.slice(0, 5).map((oppStat) => (
                                  <div key={oppStat.cap_number} className="flex justify-center md:justify-end gap-3">
                                    <span className="w-10 text-left font-bold text-primary">#{oppStat.cap_number}</span>
                                    <span className="w-12 text-center">{oppStat.shots}</span>
                                    <span className="w-12 text-center">{oppStat.goals}</span>
                                    <span className="w-12 text-center text-muted-foreground">{oppStat.shot_pct}%</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </Card>
                )}

                {/* Game Log */}
            {timestampedEvents.length > 0 && (
              <Card className="p-4">
                <h3 className="font-semibold mb-3">Game Log</h3>
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {calculateEventScores(timestampedEvents).map((event: any) => (
                    <div 
                      key={event.id} 
                      className={`flex items-center justify-between text-sm py-2 border-b last:border-0 ${
                        event.isPending ? 'bg-amber-50 -mx-3 px-3 rounded-lg' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-medium text-primary w-8">
                          {getPeriodLabel(event.periods.period_number)}
                        </span>
                        <span className="font-mono text-muted-foreground w-12">
                          {formatTime(event.game_clock_seconds)}
                        </span>
                        {event.isTimeout ? (
                          <span className="font-medium">
                            {event.team_type === 'team' ? 'Team' : 'Opponent'}
                          </span>
                        ) : (
                          <span>
                            #{event.players?.jersey_number} {event.players?.last_name}
                          </span>
                        )}
                        {event.isPending && (
                          <span className="text-[10px] font-semibold text-amber-600 bg-amber-100 px-1.5 py-0.5 rounded">
                            PENDING
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="font-medium">
                          {getStatLabel(event.stat_type, event.value)}
                        </span>
                        <span className="font-mono text-sm bg-primary/10 px-2 py-1 rounded">
                          {event.scoreAfter}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            <div className="space-y-6">
              {/* Field Players Table */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-lg font-semibold">Field Players</h3>
                  {gameStats.some(s => s.hasPendingStats && playedField(s)) && (
                    <div className="text-xs text-amber-600 font-medium bg-amber-50 px-2 py-1 rounded">
                      * = includes pending offline stats
                    </div>
                  )}
                </div>
                <div className="w-full overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12">#</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead className="text-center bg-primary/5" colSpan={10}>OFFENSE</TableHead>
                        <TableHead className="text-center bg-secondary/5" colSpan={6}>DEFENSE</TableHead>
                        <TableHead className="text-center" colSpan={2}>OTHER</TableHead>
                      </TableRow>
                      <TableRow>
                        <TableHead className="w-12"></TableHead>
                        <TableHead></TableHead>
                        <TableHead className="text-center bg-primary/5">G</TableHead>
                        <TableHead className="text-center">A</TableHead>
                        <TableHead className="text-center bg-primary/5">Miss</TableHead>
                        <TableHead className="text-center">P/B</TableHead>
                        <TableHead className="text-center bg-primary/5">Sh%</TableHead>
                        <TableHead className="text-center">5M Made</TableHead>
                        <TableHead className="text-center bg-primary/5">5M Miss</TableHead>
                        <TableHead className="text-center">5M%</TableHead>
                        <TableHead className="text-center bg-primary/5">Ex Drawn</TableHead>
                        <TableHead className="text-center">5M↑</TableHead>
                        <TableHead className="text-center bg-primary/5">ST</TableHead>
                        <TableHead className="text-center">B</TableHead>
                        <TableHead className="text-center bg-primary/5">Excluded</TableHead>
                        <TableHead className="text-center">5M Ag</TableHead>
                        <TableHead className="text-center bg-primary/5">Off TO</TableHead>
                        <TableHead className="text-center bg-secondary/5">TO</TableHead>
                        <TableHead className="text-center">Sp W</TableHead>
                        <TableHead className="text-center">Sp L</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {gameStats.filter(s => playedField(s)).map((stat) => {
                        const totalGoals = getTotalGoals(stat);
                        // Regular shooting % excludes 5-meter shots
                        const regularGoals = totalGoals - (stat.five_meter_taken_made || 0);
                        const regularShots = regularGoals + (stat.shot_miss || 0);
                        const shootingPct = regularShots > 0 ? ((regularGoals / regularShots) * 100).toFixed(1) : "0.0";
                        
                        // 5-meter shooting %
                        const fiveMeterTotal = (stat.five_meter_taken_made || 0) + (stat.five_meter_taken_miss || 0);
                        const fiveMeterPct = fiveMeterTotal > 0 ? 
                          (((stat.five_meter_taken_made || 0) / fiveMeterTotal) * 100).toFixed(1) : "0.0";
                        
                        return (
                          <TableRow 
                            key={stat.player_id}
                            className={stat.hasPendingStats ? 'bg-amber-50' : ''}
                          >
                            <TableCell className="font-bold text-primary">
                              {(() => {
                                const override = capOverridesForGame.find(o => o.player_id === stat.player_id);
                                return (
                                  <>
                                    #{override ? override.temporary_jersey_number : stat.jersey_number}
                                    {override && (
                                      <span className="ml-1 text-[10px] font-medium text-muted-foreground">
                                        (was #{override.original_jersey_number})
                                      </span>
                                    )}
                                    {stat.hasPendingStats && (
                                      <span className="ml-1 text-[10px] font-semibold text-amber-600">*</span>
                                    )}
                                  </>
                                );
                              })()}
                            </TableCell>
                            <TableCell>{stat.first_name} {stat.last_name}</TableCell>
                            <TableCell className="text-center bg-primary/5">{totalGoals}</TableCell>
                            <TableCell className="text-center">{stat.assists}</TableCell>
                            <TableCell className="text-center bg-primary/5">{stat.shot_miss}</TableCell>
                            <TableCell className="text-center">{stat.post_bar}</TableCell>
                            <TableCell className="text-center bg-primary/5">{shootingPct}%</TableCell>
                            <TableCell className="text-center">{stat.five_meter_taken_made || 0}</TableCell>
                            <TableCell className="text-center bg-primary/5">{stat.five_meter_taken_miss || 0}</TableCell>
                            <TableCell className="text-center">{fiveMeterPct}%</TableCell>
                            <TableCell className="text-center bg-primary/5">{stat.ex_five_meter || 0}</TableCell>
                            <TableCell className="text-center">{stat.earned_five_meter || 0}</TableCell>
                            <TableCell className="text-center bg-primary/5">{stat.steals}</TableCell>
                            <TableCell className="text-center">{(stat.blocks || 0) + (stat.five_on_six_blocks || 0)}</TableCell>
                            <TableCell className="text-center bg-primary/5">{stat.major_foul_against}</TableCell>
                            <TableCell className="text-center">{stat.five_meter_against || 0}</TableCell>
                            <TableCell className="text-center bg-primary/5">{stat.off_turnover || 0}</TableCell>
                            <TableCell className="text-center bg-secondary/5">{stat.turnovers || 0}</TableCell>
                            <TableCell className="text-center">{stat.sprint_won}</TableCell>
                            <TableCell className="text-center">{stat.sprint_lost}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Goalies Table */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-lg font-semibold">Goalies</h3>
                  {gameStats.some(s => s.hasPendingStats && playedGoalie(s)) && (
                    <div className="text-xs text-amber-600 font-medium bg-amber-50 px-2 py-1 rounded">
                      * = includes pending offline stats
                    </div>
                  )}
                </div>
                <div className="w-full overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12">#</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead className="text-center">Shots</TableHead>
                        <TableHead className="text-center">Sv</TableHead>
                        <TableHead className="text-center">GA</TableHead>
                        <TableHead className="text-center">Sv%</TableHead>
                        <TableHead className="text-center">A</TableHead>
                        <TableHead className="text-center">ST</TableHead>
                        <TableHead className="text-center">Off TO</TableHead>
                        <TableHead className="text-center">TO</TableHead>
                        <TableHead className="text-center">Ex/5m</TableHead>
                        <TableHead className="text-center">5M Ag</TableHead>
                        <TableHead className="text-center">G</TableHead>
                        <TableHead className="text-center">5m Sv</TableHead>
                        <TableHead className="text-center">5v6 Sv</TableHead>
                        <TableHead className="text-center">5v6 GA</TableHead>
                        <TableHead className="text-center">5m GA</TableHead>
                        <TableHead className="text-center">5m Miss</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {gameStats.filter(s => playedGoalie(s)).map((stat) => {
                        const totalSaves = (stat.saves || 0) + (stat.five_meter_save || 0) + (stat.five_on_six_save || 0);
                        const totalGA = (stat.goals_against || 0) + (stat.five_meter_goal_against || 0) + (stat.five_on_six_goal_against || 0);
                        const totalShots = totalSaves + totalGA;
                        const savePercentage = totalShots > 0
                          ? ((totalSaves / totalShots) * 100).toFixed(1)
                          : "0.0";
                        return (
                          <TableRow 
                            key={stat.player_id}
                            className={stat.hasPendingStats ? 'bg-amber-50' : ''}
                          >
                            <TableCell className="font-bold text-primary">
                              {(() => {
                                const override = capOverridesForGame.find(o => o.player_id === stat.player_id);
                                return (
                                  <>
                                    #{override ? override.temporary_jersey_number : stat.jersey_number}
                                    {override && (
                                      <span className="ml-1 text-[10px] font-medium text-muted-foreground">
                                        (was #{override.original_jersey_number})
                                      </span>
                                    )}
                                    {stat.hasPendingStats && (
                                      <span className="ml-1 text-[10px] font-semibold text-amber-600">*</span>
                                    )}
                                  </>
                                );
                              })()}
                            </TableCell>
                            <TableCell>{stat.first_name} {stat.last_name}</TableCell>
                            <TableCell className="text-center">{totalShots}</TableCell>
                            <TableCell className="text-center">{totalSaves}</TableCell>
                            <TableCell className="text-center">{totalGA}</TableCell>
                            <TableCell className="text-center">{savePercentage}%</TableCell>
                            <TableCell className="text-center">{stat.assists}</TableCell>
                            <TableCell className="text-center">{stat.steals}</TableCell>
                            <TableCell className="text-center">{stat.off_turnover || 0}</TableCell>
                            <TableCell className="text-center">{stat.turnovers || 0}</TableCell>
                          <TableCell className="text-center">{stat.goalie_ex_five_meter}</TableCell>
                          <TableCell className="text-center">{stat.five_meter_against || 0}</TableCell>
                          <TableCell className="text-center">{getTotalGoals(stat)}</TableCell>
                          <TableCell className="text-center">{stat.five_meter_save}</TableCell>
                          <TableCell className="text-center">{stat.five_on_six_save || 0}</TableCell>
                          <TableCell className="text-center">{stat.five_on_six_goal_against || 0}</TableCell>
                          <TableCell className="text-center">{stat.five_meter_goal_against}</TableCell>
                          <TableCell className="text-center">{stat.five_meter_miss}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>
              </>
            )}
          </TabsContent>


          <TabsContent value="quarter" className="space-y-4">
            {!isOnline ? (
              <Card className="p-8 text-center">
                <div className="flex flex-col items-center gap-4">
                  <WifiOff className="h-12 w-12 text-muted-foreground" />
                  <div>
                    <h3 className="text-lg font-semibold mb-2">Online Connection Required</h3>
                    <p className="text-muted-foreground">
                      This analytics tab requires an internet connection.
                    </p>
                  </div>
                </div>
              </Card>
            ) : (
              <>
                <GameFilterSelector 
                  games={games.filter(g => g.status === 'completed')}
                  selectedGameIds={selectedGameIds}
                  onSelectionChange={setSelectedGameIds}
                />
                
                <div className="text-sm text-muted-foreground mb-4">
                  Viewing stats for {selectedGameIds.length} game{selectedGameIds.length !== 1 ? 's' : ''} (only completed games shown)
                </div>
                
                <QuarterAnalysis key={`quarter-${selectedGameIds.join(',')}`} selectedGameIds={selectedGameIds} />
              </>
            )}
          </TabsContent>

          <TabsContent value="goalies" className="space-y-4">
            {!isOnline ? (
              <Card className="p-8 text-center">
                <div className="flex flex-col items-center gap-4">
                  <WifiOff className="h-12 w-12 text-muted-foreground" />
                  <div>
                    <h3 className="text-lg font-semibold mb-2">Online Connection Required</h3>
                    <p className="text-muted-foreground">
                      This analytics tab requires an internet connection.
                    </p>
                  </div>
                </div>
              </Card>
            ) : (
              <>
                <GameFilterSelector 
                  games={games}
                  selectedGameIds={selectedGameIds}
                  onSelectionChange={setSelectedGameIds}
                />
                
                <UnsyncedExportWarning gameIds={selectedGameIds} className="mb-4" />

                <div className="flex items-center justify-between mb-4">
                  <div className="text-sm text-muted-foreground">
                    Viewing stats for {selectedGameIds.length} game{selectedGameIds.length !== 1 ? 's' : ''}
                  </div>
                  <Button onClick={() => setShowSeasonExportDialog(true)} disabled={selectedGameIds.length === 0}>
                    <Download className="h-4 w-4 mr-2" />
                    Export FLUX PDF
                  </Button>
                </div>
                
                <div className="space-y-2">
              {goalieStats.map((stat) => {
                const totalSaves = (stat.saves || 0) + (stat.five_meter_save || 0) + (stat.five_on_six_save || 0);
                const totalGA = (stat.goals_against || 0) + (stat.five_meter_goal_against || 0) + (stat.five_on_six_goal_against || 0);
                const gamesPlayed = stat.games_played || 1;
                
                return (
                  <Card key={stat.player_id} className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="text-2xl font-bold text-primary">
                          #{stat.players?.jersey_number}
                        </div>
                        <div>
                          <div className="font-semibold">
                            {stat.players?.first_name} {stat.players?.last_name}
                          </div>
                          <div className="text-sm text-muted-foreground">
                            {stat.games_played || 0} GP
                          </div>
                        </div>
                      </div>
                      <div className="text-right space-y-1">
                        <div className="text-2xl font-bold">
                          {totalSaves}
                        </div>
                        <div className="text-xs text-muted-foreground">Saves</div>
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-4 gap-3 text-sm">
                      <div>
                        <div className="text-muted-foreground">Shots</div>
                        <div className="font-semibold">{totalSaves + totalGA}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">GA</div>
                        <div className="font-semibold">{totalGA}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Save %</div>
                        <div className="font-semibold">
                          {totalSaves + totalGA > 0
                            ? ((totalSaves / (totalSaves + totalGA)) * 100).toFixed(1)
                            : "0.0"}%
                        </div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Saves/G</div>
                        <div className="font-semibold">
                          {(totalSaves / gamesPlayed).toFixed(1)}
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
              </>
            )}
          </TabsContent>

          <TabsContent value="leaders" className="space-y-4">
            {!isOnline ? (
              <Card className="p-8 text-center">
                <div className="flex flex-col items-center gap-4">
                  <WifiOff className="h-12 w-12 text-muted-foreground" />
                  <div>
                    <h3 className="text-lg font-semibold mb-2">Online Connection Required</h3>
                    <p className="text-muted-foreground">
                      This analytics tab requires an internet connection.
                    </p>
                  </div>
                </div>
              </Card>
            ) : (
              <>
                <GameFilterSelector 
                  games={games}
                  selectedGameIds={selectedGameIds}
                  onSelectionChange={setSelectedGameIds}
                />
                
                <div className="text-sm text-muted-foreground mb-4">
                  Viewing stats for {selectedGameIds.length} game{selectedGameIds.length !== 1 ? 's' : ''}
                </div>
            
            <Card className="p-4">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold">Top 5 Leaders</h3>
                <Select value={selectedLeaderStat} onValueChange={setSelectedLeaderStat}>
                  <SelectTrigger className="w-[250px]">
                    <SelectValue placeholder="Select stat" />
                  </SelectTrigger>
                  <SelectContent>
                    {leaderboardStats.map(stat => (
                      <SelectItem key={stat.value} value={stat.value}>
                        {stat.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              
              <div className="space-y-2">
                {getLeadersForStat(selectedLeaderStat).map((stat, idx) => {
                  const selectedStat = leaderboardStats.find(s => s.value === selectedLeaderStat);
                  const value = (stat as any)[selectedLeaderStat];
                  
                  return (
                    <div key={stat.player_id} className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <span className="text-xl font-bold text-muted-foreground w-6">
                          {idx + 1}
                        </span>
                        <span>
                          #{stat.players?.jersey_number} {stat.players?.last_name}
                        </span>
                      </div>
                      <span className="font-bold text-primary">
                        {selectedStat ? selectedStat.format(value || 0) : "0"}
                      </span>
                    </div>
                  );
                })}
                
                {getLeadersForStat(selectedLeaderStat).length === 0 && (
                  <p className="text-center text-muted-foreground py-4">
                    No data available for this stat
                  </p>
                )}
              </div>
            </Card>
              </>
            )}
          </TabsContent>
        </Tabs>
        
        <ExportStatSheetDialog
          open={showSeasonSheetDialog}
          onOpenChange={setShowSeasonSheetDialog}
          gameIds={selectedGameIds}
          teamName={team?.name || ""}
        />

        <ExportSeasonPdfDialog

          open={showSeasonExportDialog}
          onOpenChange={setShowSeasonExportDialog}
          gameIds={selectedGameIds}
          teamName={team?.name || ""}
          teamId={team?.id || ""}
        />
      </div>
    </div>
  );
}
