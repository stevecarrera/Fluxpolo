import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { getPendingStats } from "@/lib/offline";
import { Target, TrendingUp, Shield, Save } from "lucide-react";

interface ShotDetailSummaryProps {
  gameId: string | null;
  periodId?: string | null;
}

interface ShotDetailCounts {
  post_bar: number;
  wide: number;
  field_block: number;
  goalie_block: number;
  total: number;
  made: number;
}

export function ShotDetailSummary({ gameId, periodId }: ShotDetailSummaryProps) {
  const [counts, setCounts] = useState<ShotDetailCounts>({
    post_bar: 0,
    wide: 0,
    field_block: 0,
    goalie_block: 0,
    total: 0,
    made: 0,
  });

  useEffect(() => {
    if (!gameId) return;

    const loadShotDetails = async () => {
      // Query for misses (excluding 5M)
      let missQuery = supabase
        .from("stat_events")
        .select("value, stat_type")
        .eq("game_id", gameId)
        .in("stat_type", [
          "shot_miss",
          "ejection_shot_miss",
          "direct_shot_miss"
        ]);

      // Query for makes (excluding 5M)
      let madeQuery = supabase
        .from("stat_events")
        .select("stat_type")
        .eq("game_id", gameId)
        .in("stat_type", [
          "goal",
          "ejection_shot_made",
          "direct_shot_made"
        ]);

      if (periodId) {
        missQuery = missQuery.eq("period_id", periodId);
        madeQuery = madeQuery.eq("period_id", periodId);
      }

      const [missResult, madeResult] = await Promise.all([
        missQuery,
        madeQuery
      ]);

      if (missResult.error) {
        console.error("Error loading shot misses:", missResult.error);
        return;
      }

      if (madeResult.error) {
        console.error("Error loading shot makes:", madeResult.error);
        return;
      }

      // Get pending offline stats
      const pendingStats = await getPendingStats();
      const pendingMisses = pendingStats.filter((event: any) => 
        event.gameId === gameId &&
        (!periodId || event.periodId === periodId) &&
        ["shot_miss", "ejection_shot_miss", "direct_shot_miss"].includes(event.statType)
      );
      
      const pendingMakes = pendingStats.filter((event: any) => 
        event.gameId === gameId &&
        (!periodId || event.periodId === periodId) &&
        ["goal", "ejection_shot_made", "direct_shot_made"].includes(event.statType)
      );

      const newCounts: ShotDetailCounts = {
        post_bar: 0,
        wide: 0,
        field_block: 0,
        goalie_block: 0,
        total: (missResult.data?.length || 0) + pendingMisses.length,
        made: (madeResult.data?.length || 0) + pendingMakes.length,
      };

      // Process Supabase misses
      missResult.data?.forEach((event) => {
        if (event.value && typeof event.value === 'object' && 'shot_detail' in event.value) {
          const shotDetail = event.value.shot_detail as string;
          if (shotDetail) {
            if (shotDetail === "post_bar") newCounts.post_bar++;
            else if (shotDetail === "wide") newCounts.wide++;
            else if (shotDetail === "field_block") newCounts.field_block++;
            else if (shotDetail === "goalie_block") newCounts.goalie_block++;
          }
        }
      });

      // Process pending misses
      pendingMisses.forEach((event: any) => {
        if (event.value && typeof event.value === 'object' && 'shot_detail' in event.value) {
          const shotDetail = event.value.shot_detail as string;
          if (shotDetail) {
            if (shotDetail === "post_bar") newCounts.post_bar++;
            else if (shotDetail === "wide") newCounts.wide++;
            else if (shotDetail === "field_block") newCounts.field_block++;
            else if (shotDetail === "goalie_block") newCounts.goalie_block++;
          }
        }
      });

      setCounts(newCounts);
    };

    loadShotDetails();
  }, [gameId, periodId]);

  if (counts.total === 0 && counts.made === 0) return null;

  const totalShots = counts.made + counts.total;
  const shootingPercentage = totalShots > 0 ? ((counts.made / totalShots) * 100).toFixed(1) : '0.0';

  return (
    <Card className="p-4 bg-gradient-to-br from-orange-50 to-red-50 border-orange-200">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Shot Details</h3>
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold text-gray-900">
              {counts.made} / {totalShots}
            </span>
            <span className="text-xs font-medium text-gray-600">
              ({shootingPercentage}%)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {/* Post/Bar */}
          <div className="flex items-center gap-2 bg-white/80 rounded-lg p-2.5 border border-orange-200/50">
            <div className="bg-orange-100 rounded-lg p-2">
              <Target className="h-4 w-4 text-orange-600" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs text-gray-600 font-medium">Post/Bar</div>
              <div className="text-lg font-bold text-gray-900">{counts.post_bar}</div>
            </div>
          </div>

          {/* Wide */}
          <div className="flex items-center gap-2 bg-white/80 rounded-lg p-2.5 border border-orange-200/50">
            <div className="bg-blue-100 rounded-lg p-2">
              <TrendingUp className="h-4 w-4 text-blue-600" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs text-gray-600 font-medium">Wide</div>
              <div className="text-lg font-bold text-gray-900">{counts.wide}</div>
            </div>
          </div>

          {/* Blocked */}
          <div className="flex items-center gap-2 bg-white/80 rounded-lg p-2.5 border border-orange-200/50">
            <div className="bg-purple-100 rounded-lg p-2">
              <Shield className="h-4 w-4 text-purple-600" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs text-gray-600 font-medium">Blocked</div>
              <div className="text-lg font-bold text-gray-900">{counts.field_block}</div>
            </div>
          </div>

          {/* Saved */}
          <div className="flex items-center gap-2 bg-white/80 rounded-lg p-2.5 border border-orange-200/50">
            <div className="bg-green-100 rounded-lg p-2">
              <Save className="h-4 w-4 text-green-600" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs text-gray-600 font-medium">Saved</div>
              <div className="text-lg font-bold text-gray-900">{counts.goalie_block}</div>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}
