// Turns periods that were started offline into real periods, and points the
// queued stats and timeouts recorded in them at the real period id.
import { replacePeriodInList } from "@/lib/offlineMerge";

export interface PeriodRow {
  id: string;
  game_id: string;
  period_number: number;
  created_at: string;
}

export interface PendingPeriodItem {
  id: string; // temporary id, `offline-period-…`
  gameId: string;
  periodNumber: number;
  timestamp: number;
}

export interface PendingPeriodDeps {
  getPendingPeriods: () => Promise<PendingPeriodItem[]>;
  /** Existing period for (game, number), or null. Throws when the lookup fails. */
  findPeriod: (gameId: string, periodNumber: number) => Promise<PeriodRow | null>;
  /** Creates the period. Throws when the insert fails. */
  insertPeriod: (gameId: string, periodNumber: number) => Promise<PeriodRow>;
  remapPendingPeriodId: (tempId: string, realId: string) => Promise<number>;
  getCachedPeriods: (gameId: string) => Promise<PeriodRow[]>;
  cachePeriods: (gameId: string, periods: PeriodRow[]) => Promise<void>;
  clearPendingPeriod: (id: string) => Promise<void>;
  storage?: Pick<Storage, "getItem" | "setItem">;
  rememberResolved?: (tempId: string, realId: string) => void;
}

export interface ResolvedPeriod {
  tempId: string;
  realId: string;
  gameId: string;
  periodNumber: number;
  created: boolean;
}

export async function resolvePendingPeriods(deps: PendingPeriodDeps): Promise<{
  resolved: ResolvedPeriod[];
  failed: PendingPeriodItem[];
}> {
  const pending = [...(await deps.getPendingPeriods())].sort(
    (a, b) => a.periodNumber - b.periodNumber || a.timestamp - b.timestamp,
  );
  const resolved: ResolvedPeriod[] = [];
  const failed: PendingPeriodItem[] = [];

  for (const item of pending) {
    try {
      // Idempotent: reuse the period if it already exists (earlier attempt,
      // another device, or two offline periods with the same number).
      let real = await deps.findPeriod(item.gameId, item.periodNumber);
      let created = false;

      if (!real) {
        try {
          real = await deps.insertPeriod(item.gameId, item.periodNumber);
          created = true;
        } catch (insertError: any) {
          // Lost a race with another insert: use the row that won.
          if (insertError?.code === "23505") {
            real = await deps.findPeriod(item.gameId, item.periodNumber);
          }
          if (!real) throw insertError;
        }
      }

      await deps.remapPendingPeriodId(item.id, real.id);
      deps.rememberResolved?.(item.id, real.id);

      const cached = await deps.getCachedPeriods(item.gameId);
      await deps.cachePeriods(item.gameId, replacePeriodInList(cached, item.id, real));

      const key = `selectedPeriodId_${item.gameId}`;
      if (deps.storage && deps.storage.getItem(key) === item.id) {
        deps.storage.setItem(key, real.id);
      }

      await deps.clearPendingPeriod(item.id);
      resolved.push({ tempId: item.id, realId: real.id, gameId: item.gameId, periodNumber: item.periodNumber, created });
    } catch (error) {
      console.error("[pendingPeriodSync] Could not sync offline period:", error);
      failed.push(item);
    }
  }

  return { resolved, failed };
}
