// Reads and refreshes the per-game offline copy of synced events and timeouts,
// and combines it with the offline queue.
import { supabase } from "@/integrations/supabase/client";
import {
  cacheStatEvents,
  cacheTimeouts,
  getCachedPeriods,
  getCachedStatEvents,
  getCachedTimeouts,
  getPendingPeriods,
  getPendingStats,
  getPendingTimeouts,
} from "@/lib/offline";
import {
  countPendingForGames,
  mergeStatEvents,
  mergeTimeouts,
  pendingStatToRow,
  pendingTimeoutToRow,
} from "@/lib/offlineMerge";

const PAGE_SIZE = 1000;

async function fetchAndCache(gameId: string): Promise<boolean> {
  try {
    const events: any[] = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await (supabase.from as any)("stat_events")
        .select("id, game_id, period_id, player_id, stat_type, game_clock_seconds, value, created_at")
        .eq("game_id", gameId)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, from + PAGE_SIZE - 1);
      if (error || !data) return false;
      events.push(...data);
      if (data.length < PAGE_SIZE) break;
    }

    const { data: timeouts, error: timeoutError } = await (supabase.from as any)("timeouts")
      .select("*")
      .eq("game_id", gameId);
    if (timeoutError || !timeouts) return false;

    await cacheStatEvents(gameId, events);
    await cacheTimeouts(gameId, timeouts);
    return true;
  } catch (error) {
    console.log("[offlineGameData] Could not refresh event cache:", error);
    return false;
  }
}

const refreshState = new Map<string, { running: Promise<boolean>; next: Promise<boolean> | null }>();

/**
 * Re-download a game's synced events and timeouts and store them for offline
 * use. Calls made while a refresh is running share one follow-up refresh, so
 * an older result can never overwrite a newer one.
 */
export function refreshGameEventCache(gameId: string): Promise<boolean> {
  if (!gameId || (typeof navigator !== "undefined" && !navigator.onLine)) {
    return Promise.resolve(false);
  }

  const state = refreshState.get(gameId);
  if (!state) {
    const running = fetchAndCache(gameId).finally(() => {
      const current = refreshState.get(gameId);
      if (current && current.running === running && !current.next) {
        refreshState.delete(gameId);
      }
    });
    refreshState.set(gameId, { running, next: null });
    return running;
  }

  if (!state.next) {
    state.next = state.running
      .catch(() => false)
      .then(() => {
        refreshState.delete(gameId);
        return refreshGameEventCache(gameId);
      });
  }
  return state.next;
}

/** Fire-and-forget cache refresh after an online load. */
export function refreshGameEventCacheInBackground(gameId: string) {
  void refreshGameEventCache(gameId);
}

type PeriodRef = { period_number: number } | null;

function periodLookup(periods: any[]) {
  const map = new Map<string, number>(periods.map((p: any) => [p.id, p.period_number]));
  return (periodId: string | null | undefined): PeriodRef =>
    periodId && map.has(periodId) ? { period_number: map.get(periodId)! } : null;
}

/** Queued stats and timeouts of one game, shaped like database rows. */
export async function getPendingRowsForGame(gameId: string) {
  const [pendingStats, pendingTimeouts, periods] = await Promise.all([
    getPendingStats(),
    getPendingTimeouts(),
    getCachedPeriods(gameId),
  ]);
  const lookup = periodLookup(periods);
  return {
    periods,
    stats: pendingStats
      .filter((ps) => ps.gameId === gameId)
      .map((ps) => ({ ...pendingStatToRow(ps), periods: lookup(ps.periodId) })),
    timeouts: pendingTimeouts
      .filter((pt) => pt.gameId === gameId)
      .map((pt) => ({ ...pendingTimeoutToRow(pt), periods: lookup(pt.periodId) })),
  };
}

/**
 * Everything known about a game without the network: cached synced events and
 * timeouts, plus the queued ones, merged without duplicates. Every row carries
 * `periods: { period_number }` like the online queries do.
 */
export async function getOfflineGameSnapshot(gameId: string) {
  const [cachedEvents, cachedTimeouts, pending] = await Promise.all([
    getCachedStatEvents(gameId),
    getCachedTimeouts(gameId),
    getPendingRowsForGame(gameId),
  ]);
  const lookup = periodLookup(pending.periods);

  const syncedEvents = cachedEvents.map((e: any) => ({ ...e, periods: lookup(e.period_id) }));
  const syncedTimeouts = cachedTimeouts.map((t: any) => ({ ...t, periods: lookup(t.period_id) }));

  return {
    periods: pending.periods as Array<{ id: string; game_id: string; period_number: number; created_at: string }>,
    syncedEvents,
    syncedTimeouts,
    pendingEvents: pending.stats,
    pendingTimeouts: pending.timeouts,
    events: mergeStatEvents<any, any>(syncedEvents, pending.stats),
    timeouts: mergeTimeouts<any, any>(syncedTimeouts, pending.timeouts),
  };
}

/**
 * Stat rows of the given types for a game: the live rows when the query
 * succeeds, otherwise the offline copy; queued events are added either way.
 * `select` must include id, stat_type and value.
 */
export async function loadMergedStatRows(options: {
  gameId: string;
  select: string;
  statTypes: string[];
}): Promise<any[]> {
  const { gameId, select, statTypes } = options;
  let synced: any[] | null = null;

  if (typeof navigator === "undefined" || navigator.onLine) {
    try {
      const { data, error } = await (supabase.from as any)("stat_events")
        .select(select)
        .eq("game_id", gameId)
        .in("stat_type", statTypes);
      if (!error && data) synced = data;
    } catch (error) {
      console.log("[loadMergedStatRows] Query failed, using offline copy");
    }
  }

  if (synced === null) {
    const snapshot = await getOfflineGameSnapshot(gameId);
    return snapshot.events.filter((e: any) => statTypes.includes(e.stat_type));
  }

  const pending = await getPendingRowsForGame(gameId);
  return mergeStatEvents<any, any>(
    synced,
    pending.stats.filter((e) => statTypes.includes(e.stat_type)),
  );
}

/** Number of unsynced offline items (stats, timeouts, periods) for the given games. */
export async function countUnsyncedForGames(gameIds: string[]): Promise<number> {
  const ids = gameIds.filter(Boolean);
  if (ids.length === 0) return 0;
  const [stats, timeouts, periods] = await Promise.all([
    getPendingStats(),
    getPendingTimeouts(),
    getPendingPeriods(),
  ]);
  return countPendingForGames(ids, { stats, timeouts, periods });
}
