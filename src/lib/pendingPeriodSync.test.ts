import { describe, it, expect } from "vitest";
import { resolvePendingPeriods, type PendingPeriodItem, type PeriodRow } from "./pendingPeriodSync";
import { remapPeriodId } from "./offlineMerge";

/** In-memory stand-ins for the server, the offline queue and localStorage. */
function setup(options: {
  server?: PeriodRow[];
  pendingPeriods: PendingPeriodItem[];
  stats?: Array<{ id: string; periodId: string | null }>;
  timeouts?: Array<{ id: string; periodId: string | null }>;
  cached?: Record<string, PeriodRow[]>;
  storage?: Record<string, string>;
  failInsert?: boolean;
}) {
  const state = {
    server: [...(options.server || [])],
    pendingPeriods: [...options.pendingPeriods],
    stats: [...(options.stats || [])],
    timeouts: [...(options.timeouts || [])],
    cached: { ...(options.cached || {}) } as Record<string, PeriodRow[]>,
    storage: { ...(options.storage || {}) } as Record<string, string>,
    inserts: 0,
    order: [] as number[],
  };

  const deps = {
    getPendingPeriods: async () => state.pendingPeriods,
    findPeriod: async (gameId: string, n: number) =>
      state.server.find((p) => p.game_id === gameId && p.period_number === n) ?? null,
    insertPeriod: async (gameId: string, n: number) => {
      if (options.failInsert) throw { message: "TypeError: Failed to fetch" };
      state.inserts++;
      state.order.push(n);
      const row = { id: `real-${gameId}-${n}`, game_id: gameId, period_number: n, created_at: "2026-01-01T00:00:00.000Z" };
      state.server.push(row);
      return row;
    },
    remapPendingPeriodId: async (tempId: string, realId: string) => {
      const s = remapPeriodId(state.stats, tempId, realId);
      const t = remapPeriodId(state.timeouts, tempId, realId);
      state.stats = s.items;
      state.timeouts = t.items;
      return s.changed + t.changed;
    },
    getCachedPeriods: async (gameId: string) => state.cached[gameId] || [],
    cachePeriods: async (gameId: string, periods: PeriodRow[]) => {
      state.cached[gameId] = periods;
    },
    clearPendingPeriod: async (id: string) => {
      state.pendingPeriods = state.pendingPeriods.filter((p) => p.id !== id);
    },
    storage: {
      getItem: (key: string) => state.storage[key] ?? null,
      setItem: (key: string, value: string) => {
        state.storage[key] = value;
      },
    },
  };

  return { state, deps };
}

const q4: PeriodRow = { id: "real-q4", game_id: "g1", period_number: 4, created_at: "2026-01-01T00:00:00.000Z" };
const tempOt1 = "offline-period-ot1";

describe("resolvePendingPeriods", () => {
  it("creates the period and remaps queued stats and timeouts to its real id", async () => {
    const { state, deps } = setup({
      server: [q4],
      pendingPeriods: [{ id: tempOt1, gameId: "g1", periodNumber: 5, timestamp: 1 }],
      stats: [
        { id: "a", periodId: tempOt1 },
        { id: "b", periodId: "real-q4" },
      ],
      timeouts: [{ id: "t", periodId: tempOt1 }],
      cached: { g1: [q4, { id: tempOt1, game_id: "g1", period_number: 5, created_at: "x" }] },
      storage: { selectedPeriodId_g1: tempOt1 },
    });

    const result = await resolvePendingPeriods(deps);

    expect(result.failed).toEqual([]);
    expect(result.resolved).toEqual([
      { tempId: tempOt1, realId: "real-g1-5", gameId: "g1", periodNumber: 5, created: true },
    ]);
    expect(state.stats.map((s) => s.periodId)).toEqual(["real-g1-5", "real-q4"]);
    expect(state.timeouts.map((t) => t.periodId)).toEqual(["real-g1-5"]);
    expect(state.cached.g1.map((p) => p.id)).toEqual(["real-q4", "real-g1-5"]);
    expect(state.storage.selectedPeriodId_g1).toBe("real-g1-5");
    expect(state.pendingPeriods).toEqual([]);
  });

  it("is idempotent: reuses a period that already exists instead of inserting again", async () => {
    const existingOt: PeriodRow = { id: "real-ot1", game_id: "g1", period_number: 5, created_at: "x" };
    const { state, deps } = setup({
      server: [q4, existingOt],
      pendingPeriods: [{ id: tempOt1, gameId: "g1", periodNumber: 5, timestamp: 1 }],
      stats: [{ id: "a", periodId: tempOt1 }],
      storage: { selectedPeriodId_g1: "real-q4" },
    });

    const result = await resolvePendingPeriods(deps);

    expect(state.inserts).toBe(0);
    expect(result.resolved[0]).toMatchObject({ realId: "real-ot1", created: false });
    expect(state.stats[0].periodId).toBe("real-ot1");
    // A selection that no longer points at the temp id is left alone
    expect(state.storage.selectedPeriodId_g1).toBe("real-q4");
    expect(state.server.filter((p) => p.period_number === 5)).toHaveLength(1);
  });

  it("processes periods in ascending period number", async () => {
    const { state, deps } = setup({
      server: [q4],
      pendingPeriods: [
        { id: "offline-period-ot2", gameId: "g1", periodNumber: 6, timestamp: 2 },
        { id: tempOt1, gameId: "g1", periodNumber: 5, timestamp: 1 },
      ],
    });

    await resolvePendingPeriods(deps);
    expect(state.order).toEqual([5, 6]);
  });

  it("leaves the period and its queued items untouched when the server cannot be reached", async () => {
    const { state, deps } = setup({
      server: [q4],
      pendingPeriods: [{ id: tempOt1, gameId: "g1", periodNumber: 5, timestamp: 1 }],
      stats: [{ id: "a", periodId: tempOt1 }],
      failInsert: true,
    });

    const result = await resolvePendingPeriods(deps);

    expect(result.resolved).toEqual([]);
    expect(result.failed.map((p) => p.id)).toEqual([tempOt1]);
    expect(state.stats[0].periodId).toBe(tempOt1);
    expect(state.pendingPeriods).toHaveLength(1);
  });
});
