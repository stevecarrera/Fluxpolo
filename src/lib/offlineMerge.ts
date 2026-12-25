// Pure helpers for combining already-synced events (cached per game) with
// events still waiting in the offline queue. No IndexedDB or network access.

export const OFFLINE_PERIOD_PREFIX = "offline-period-";

export const TEAM_GOAL_TYPES = ["goal", "ejection_shot_made", "five_meter_taken_made", "direct_shot_made"];
export const OPPONENT_GOAL_TYPES = ["goal_against", "five_meter_goal_against", "five_on_six_goal_against"];

export function isOfflinePeriodId(id: unknown): id is string {
  return typeof id === "string" && id.startsWith(OFFLINE_PERIOD_PREFIX);
}

export function getOfflineUid(value: any): string | null {
  if (value && typeof value === "object" && typeof value.__offline_uid === "string") {
    return value.__offline_uid;
  }
  return null;
}

/** True when a Supabase error (or a thrown one) comes from the connection, not the data. */
export function isNetworkError(error: any): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  if (!error) return false;
  if (error.code) return false; // Postgres / PostgREST errors carry a code
  const message = String(error.message || error.details || error || "");
  return /failed to fetch|networkerror|network request failed|load failed|fetch|timeout|timed out|aborted/i.test(message);
}

export interface QueuedStat {
  id: string | number;
  gameId: string;
  periodId: string | null;
  playerId: string;
  statType: string;
  gameClockSeconds: number | null;
  value: any;
  timestamp: number;
}

export interface QueuedTimeout {
  id: string | number;
  gameId: string;
  periodId: string;
  teamType: string;
  timeoutType: string;
  gameClockSeconds: number;
  timestamp: number;
}

/** A queued stat in the same shape as a stat_events row. */
export function pendingStatToRow(ps: QueuedStat) {
  return {
    id: `pending-${ps.id}`,
    game_id: ps.gameId,
    period_id: ps.periodId,
    player_id: ps.playerId,
    stat_type: ps.statType,
    game_clock_seconds: ps.gameClockSeconds,
    value: ps.value,
    created_at: new Date(ps.timestamp).toISOString(),
    isPending: true as const,
  };
}

/** A queued timeout in the same shape as a timeouts row. */
export function pendingTimeoutToRow(pt: QueuedTimeout) {
  return {
    id: `pending-timeout-${pt.id}`,
    game_id: pt.gameId,
    period_id: pt.periodId,
    team_type: pt.teamType,
    timeout_type: pt.timeoutType,
    game_clock_seconds: pt.gameClockSeconds,
    created_at: new Date(pt.timestamp).toISOString(),
    isPending: true as const,
  };
}

/** A synced stat_events row in the shape of a queued stat (used by stat aggregation). */
export function rowToQueuedStat(row: any): QueuedStat & { synced: true } {
  return {
    id: row.id,
    gameId: row.game_id,
    periodId: row.period_id,
    playerId: row.player_id,
    statType: row.stat_type,
    gameClockSeconds: row.game_clock_seconds,
    value: row.value,
    timestamp: row.created_at ? new Date(row.created_at).getTime() : 0,
    synced: true,
  };
}

/**
 * Synced events first, then queued ones that are not already among them.
 * A queued event counts as already synced when its __offline_uid appears on a
 * synced row; otherwise rows are matched on id.
 */
export function mergeStatEvents<S extends { id?: any; value?: any }, P extends { id?: any; value?: any }>(
  synced: S[],
  pending: P[],
): Array<S | P> {
  const merged: Array<S | P> = [];
  const seenIds = new Set<string>();
  const seenUids = new Set<string>();

  for (const row of synced || []) {
    const id = row.id != null ? String(row.id) : null;
    if (id && seenIds.has(id)) continue;
    if (id) seenIds.add(id);
    const uid = getOfflineUid(row.value);
    if (uid) seenUids.add(uid);
    merged.push(row);
  }

  for (const row of pending || []) {
    const uid = getOfflineUid(row.value);
    if (uid && seenUids.has(uid)) continue;
    const id = row.id != null ? String(row.id) : null;
    if (id && seenIds.has(id)) continue;
    if (uid) seenUids.add(uid);
    if (id) seenIds.add(id);
    merged.push(row);
  }

  return merged;
}

export function timeoutKey(t: { period_id?: any; team_type?: any; timeout_type?: any; game_clock_seconds?: any }) {
  return [t.period_id, t.team_type, t.timeout_type, t.game_clock_seconds].join("|");
}

/**
 * Synced timeouts first, then queued ones that do not repeat a timeout already
 * listed (same period, team, type and clock), which is the same rule the sync uses.
 */
export function mergeTimeouts<S extends Record<string, any>, P extends Record<string, any>>(
  synced: S[],
  pending: P[],
): Array<S | P> {
  const merged: Array<S | P> = [];
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();

  for (const row of synced || []) {
    const id = row.id != null ? String(row.id) : null;
    if (id && seenIds.has(id)) continue;
    if (id) seenIds.add(id);
    seenKeys.add(timeoutKey(row));
    merged.push(row);
  }

  for (const row of pending || []) {
    const id = row.id != null ? String(row.id) : null;
    if (id && seenIds.has(id)) continue;
    const key = timeoutKey(row);
    if (seenKeys.has(key)) continue;
    if (id) seenIds.add(id);
    seenKeys.add(key);
    merged.push(row);
  }

  return merged;
}

/** Cumulative team / opponent score at the end of each period. */
export function computeCumulativePeriodScores(
  periods: Array<{ id: string; period_number: number }>,
  events: Array<{ period_id?: string | null; stat_type: string }>,
) {
  const ordered = [...(periods || [])].sort((a, b) => a.period_number - b.period_number);
  let team = 0;
  let opponent = 0;

  return ordered.map((period) => {
    for (const event of events || []) {
      if (event.period_id !== period.id) continue;
      if (TEAM_GOAL_TYPES.includes(event.stat_type)) team++;
      else if (OPPONENT_GOAL_TYPES.includes(event.stat_type)) opponent++;
    }
    return {
      period_id: period.id,
      period_number: period.period_number,
      team_score: team,
      opponent_score: opponent,
    };
  });
}

/** Point queued items recorded against a temporary period at the real period id. */
export function remapPeriodId<T extends { periodId: string | null }>(
  items: T[],
  tempId: string,
  realId: string,
): { items: T[]; changed: number } {
  let changed = 0;
  const next = (items || []).map((item) => {
    if (item.periodId !== tempId) return item;
    changed++;
    return { ...item, periodId: realId };
  });
  return { items: next, changed };
}

/** Swap a temporary period for the real one in a game's period list (no duplicates). */
export function replacePeriodInList<T extends { id: string; period_number: number }>(
  periods: T[],
  tempId: string,
  real: T,
): T[] {
  const next = (periods || []).filter(
    (p) => p.id !== tempId && p.id !== real.id && p.period_number !== real.period_number,
  );
  next.push(real);
  return next.sort((a, b) => a.period_number - b.period_number);
}

/** Add periods started offline (not yet on the server) to a period list. */
export function mergePendingPeriods(
  periods: Array<{ id: string; game_id: string; period_number: number; created_at: string }>,
  pendingPeriods: Array<{ id: string; gameId: string; periodNumber: number; timestamp: number }>,
  gameId: string,
) {
  const next = [...(periods || [])];
  for (const pp of pendingPeriods || []) {
    if (pp.gameId !== gameId) continue;
    if (next.some((p) => p.id === pp.id || p.period_number === pp.periodNumber)) continue;
    next.push({
      id: pp.id,
      game_id: pp.gameId,
      period_number: pp.periodNumber,
      created_at: new Date(pp.timestamp).toISOString(),
    });
  }
  return next.sort((a, b) => a.period_number - b.period_number);
}

/** How many queued items belong to the given games. */
export function countPendingForGames(
  gameIds: string[],
  queues: { stats?: Array<{ gameId: string }>; timeouts?: Array<{ gameId: string }>; periods?: Array<{ gameId: string }> },
): number {
  const wanted = new Set(gameIds.filter(Boolean));
  if (wanted.size === 0) return 0;
  const count = (list?: Array<{ gameId: string }>) => (list || []).filter((i) => wanted.has(i.gameId)).length;
  return count(queues.stats) + count(queues.timeouts) + count(queues.periods);
}

/**
 * Oldest first. Queue ids are random UUIDs, so the stores no longer return
 * items in the order they were recorded; syncing must follow recording order.
 */
export function sortByQueuedAt<T extends { timestamp: number }>(items: T[]): T[] {
  return [...(items || [])].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
}
