import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { getPendingStats, getCachedPlayers } from "@/lib/offline";
import { Shield, Target, AlertCircle } from "lucide-react";

interface GoalieShotsAgainstSummaryProps {
  gameId: string | null;
  periodId?: string | null;
}

interface ShotsAgainstCounts {
  saves: number;
  misses: number;
  goalsAgainst: number;
  total: number;
}

export function GoalieShotsAgainstSummary({ gameId, periodId }: GoalieShotsAgainstSummaryProps) {
  const [counts, setCounts] = useState<ShotsAgainstCounts>({
    saves: 0,
    misses: 0,
    goalsAgainst: 0,
    total: 0,
  });

  useEffect(() => {
    if (!gameId) return;

    const loadShotsAgainst = async () => {
      // Load from Supabase
      let query = supabase
        .from("stat_events")
        .select(`
          stat_type,
          player_id,
          players!inner(is_goalie)
        `)
        .eq("game_id", gameId)
        .in("stat_type", [
          "save",
          "five_meter_save",
          "five_on_six_save",
          "shot_miss",
          "goal_against",
          "five_meter_goal_against",
          "five_on_six_goal_against"
        ]);

      if (periodId) {
        query = query.eq("period_id", periodId);
      }

      const { data, error } = await query;

      if (error) {
        console.error("Error loading shots against:", error);
        return;
      }

      const newCounts: ShotsAgainstCounts = {
        saves: 0,
        misses: 0,
        goalsAgainst: 0,
        total: 0,
      };

      // Process Supabase data
      data?.forEach((event) => {
        const isGoalie = event.players?.is_goalie;
        
        switch (event.stat_type) {
          case "save":
          case "five_meter_save":
          case "five_on_six_save":
            newCounts.saves++;
            break;
          case "shot_miss":
            // Only count shot_miss if it's from a goalie
            if (isGoalie) {
              newCounts.misses++;
            }
            break;
          case "goal_against":
          case "five_meter_goal_against":
          case "five_on_six_goal_against":
            newCounts.goalsAgainst++;
            break;
        }
      });

      // Load pending stats and add them to counts
      const pendingStats = await getPendingStats();
      const cachedPlayers = await getCachedPlayers();
      
      // Create player map for quick lookup
      const playerMap = new Map(cachedPlayers.map(p => [p.id, p]));
      
      // Filter pending stats for this game/period
      const relevantPending = pendingStats.filter(ps => {
        if (ps.gameId !== gameId) return false;
        if (periodId && ps.periodId !== periodId) return false;
        return [
          "save",
          "five_meter_save",
          "five_on_six_save",
          "shot_miss",
          "goal_against",
          "five_meter_goal_against",
          "five_on_six_goal_against"
        ].includes(ps.statType);
      });

      // Add pending stats to counts (with deduplication check)
      relevantPending.forEach((ps) => {
        // Check if this event is already in Supabase data (to avoid double-counting)
        const isDuplicate = data?.some(
          (event: any) => 
            event.stat_type === ps.statType &&
            event.player_id === ps.playerId
        );
        
        if (isDuplicate) return; // Skip if already counted

        const player = playerMap.get(ps.playerId);
        const isGoalie = player?.is_goalie;
        
        switch (ps.statType) {
          case "save":
          case "five_meter_save":
          case "five_on_six_save":
            newCounts.saves++;
            break;
          case "shot_miss":
            // Only count shot_miss if it's from a goalie
            if (isGoalie) {
              newCounts.misses++;
            }
            break;
          case "goal_against":
          case "five_meter_goal_against":
          case "five_on_six_goal_against":
            newCounts.goalsAgainst++;
            break;
        }
      });

      newCounts.total = newCounts.saves + newCounts.misses + newCounts.goalsAgainst;
      setCounts(newCounts);
    };

    loadShotsAgainst();
  }, [gameId, periodId]);

  if (counts.total === 0) return null;

  const opponentShootingPercentage = counts.total > 0 ? ((counts.goalsAgainst / counts.total) * 100).toFixed(1) : '0.0';

  return (
    <Card className="p-4 bg-gradient-to-br from-blue-50 to-indigo-50 border-blue-200">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Shots Against</h3>
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold text-gray-900">
              {counts.goalsAgainst} / {counts.total}
            </span>
            <span className="text-xs font-medium text-gray-600">
              ({opponentShootingPercentage}%)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {/* Saves */}
          <div className="flex flex-col items-center gap-2 bg-white/80 rounded-lg p-2.5 border border-blue-200/50">
            <div className="bg-green-100 rounded-lg p-2">
              <Shield className="h-4 w-4 text-green-600" />
            </div>
            <div className="text-center">
              <div className="text-xs text-gray-600 font-medium">Saves</div>
              <div className="text-lg font-bold text-gray-900">{counts.saves}</div>
            </div>
          </div>

          {/* Misses */}
          <div className="flex flex-col items-center gap-2 bg-white/80 rounded-lg p-2.5 border border-blue-200/50">
            <div className="bg-orange-100 rounded-lg p-2">
              <Target className="h-4 w-4 text-orange-600" />
            </div>
            <div className="text-center">
              <div className="text-xs text-gray-600 font-medium">Misses</div>
              <div className="text-lg font-bold text-gray-900">{counts.misses}</div>
            </div>
          </div>

          {/* Goals Against */}
          <div className="flex flex-col items-center gap-2 bg-white/80 rounded-lg p-2.5 border border-blue-200/50">
            <div className="bg-red-100 rounded-lg p-2">
              <AlertCircle className="h-4 w-4 text-red-600" />
            </div>
            <div className="text-center">
              <div className="text-xs text-gray-600 font-medium">Goals</div>
              <div className="text-lg font-bold text-gray-900">{counts.goalsAgainst}</div>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}
