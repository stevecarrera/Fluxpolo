import { supabase } from "@/integrations/supabase/client";
import { getPendingStats, clearPendingStat } from "@/lib/offline";
import { findLinkedAssist, isGoalStat, GOAL_STAT_TYPES, type AssistRef, type GoalRef } from "@/lib/eventLinks";

/** The goal that was just undone or deleted, described from the row that was removed. */
export interface RemovedGoal {
  source: "queued" | "synced";
  id: string | number;
  player_id: string;
  period_id: string | null;
  game_clock_seconds: number | null;
  /** created_at of a synced row, or the queue timestamp (ms) of a queued one. */
  created_at?: string | number | null;
}

const toTime = (value: string | number | null | undefined): number | null => {
  if (value === null || value === undefined) return null;
  const time = typeof value === "number" ? value : new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
};

/**
 * Removes the assist recorded for a goal that was just undone or deleted.
 * Looks in the offline queue and, when online, in the synced events, and only
 * removes the assist paired with that exact goal (see findLinkedAssist).
 * Returns true when an assist was removed.
 */
export async function removeLinkedAssist(
  gameId: string,
  goal: RemovedGoal,
  options: { online: boolean }
): Promise<boolean> {
  type Assist = AssistRef & { source: "queued" | "synced"; id: string | number };

  const goals: GoalRef[] = [];
  const assists: Assist[] = [];

  const pending = await getPendingStats();
  for (const ps of pending as any[]) {
    if (ps.gameId !== gameId || ps.periodId !== goal.period_id) continue;
    const base = {
      key: `queued:${ps.id}`,
      period_id: ps.periodId,
      game_clock_seconds: ps.gameClockSeconds,
      time: toTime(ps.timestamp),
    };
    if (ps.statType === "assist") {
      assists.push({ ...base, source: "queued", id: ps.id, value: ps.value });
    } else if (isGoalStat(ps.statType)) {
      goals.push({ ...base, player_id: ps.playerId });
    }
  }

  if (options.online) {
    const { data, error } = await (supabase.from as any)("stat_events")
      .select("id, player_id, stat_type, period_id, game_clock_seconds, value, created_at")
      .eq("game_id", gameId)
      .eq("period_id", goal.period_id)
      .in("stat_type", [...GOAL_STAT_TYPES, "assist"]);
    if (error) {
      // Without the synced goals the pairing could be wrong: remove nothing.
      console.error("Failed to load events for assist lookup:", error);
      return false;
    }
    // Creation order, with the id as a stable tie-breaker
    const rows = [...(data || [])].sort(
      (a: any, b: any) =>
        (toTime(a.created_at) ?? 0) - (toTime(b.created_at) ?? 0) || String(a.id).localeCompare(String(b.id))
    );
    for (const row of rows as any[]) {
      const base = {
        key: `synced:${row.id}`,
        period_id: row.period_id,
        game_clock_seconds: row.game_clock_seconds,
        time: toTime(row.created_at),
      };
      if (row.stat_type === "assist") {
        assists.push({ ...base, source: "synced", id: row.id, value: row.value });
      } else {
        goals.push({ ...base, player_id: row.player_id });
      }
    }
  }

  const target: GoalRef = {
    key: `${goal.source}:${goal.id}`,
    player_id: goal.player_id,
    period_id: goal.period_id,
    game_clock_seconds: goal.game_clock_seconds,
    time: toTime(goal.created_at),
  };

  const match = findLinkedAssist(target, goals, assists);
  if (!match) return false;

  if (match.source === "queued") {
    await clearPendingStat(match.id);
    return true;
  }

  const { error } = await (supabase.from as any)("stat_events").delete().eq("id", match.id);
  if (error) {
    console.error("Failed to remove linked assist:", error);
    return false;
  }
  return true;
}
