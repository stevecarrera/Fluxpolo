import { describe, it, expect, vi, beforeEach } from "vitest";

// In-memory stand-ins for the synced table and the offline queue
const db = vi.hoisted(() => ({
  synced: [] as any[],
  queued: [] as any[],
  selectError: null as any,
}));

vi.mock("@/integrations/supabase/client", () => {
  const from = () => {
    let mode: "select" | "delete" = "select";
    const filters: Array<(row: any) => boolean> = [];
    const builder: any = {
      select: () => builder,
      delete: () => {
        mode = "delete";
        return builder;
      },
      eq: (col: string, val: any) => {
        filters.push((row) => row[col] === val);
        return builder;
      },
      in: (col: string, vals: any[]) => {
        filters.push((row) => vals.includes(row[col]));
        return builder;
      },
      then: (resolve: any) => {
        const matches = (row: any) => filters.every((f) => f(row));
        if (mode === "delete") {
          db.synced = db.synced.filter((row) => !matches(row));
          return resolve({ error: null });
        }
        if (db.selectError) return resolve({ data: null, error: db.selectError });
        return resolve({ data: db.synced.filter(matches), error: null });
      },
    };
    return builder;
  };
  return { supabase: { from } };
});

vi.mock("@/lib/offline", () => ({
  getPendingStats: async () => [...db.queued].sort((a, b) => a.timestamp - b.timestamp),
  clearPendingStat: async (id: any) => {
    db.queued = db.queued.filter((row) => row.id !== id);
  },
}));

import { removeLinkedAssist } from "./removeLinkedAssist";

const GAME = "game-1";
const at = (ms: number) => new Date(Date.UTC(2026, 0, 1) + ms).toISOString();

const syncedRow = (id: string, statType: string, playerId: string, clock: number | null, ms: number, value: any = null) => ({
  id,
  game_id: GAME,
  period_id: "q2",
  player_id: playerId,
  stat_type: statType,
  game_clock_seconds: clock,
  value,
  created_at: at(ms),
});
const queuedRow = (id: string, statType: string, playerId: string, clock: number | null, ms: number, value: any = null) => ({
  id,
  gameId: GAME,
  periodId: "q2",
  playerId,
  statType,
  gameClockSeconds: clock,
  value,
  timestamp: ms,
});

/** Deletes a synced goal the way the app does, then removes its linked assist. */
async function deleteSyncedGoal(id: string) {
  const goal = db.synced.find((row) => row.id === id);
  db.synced = db.synced.filter((row) => row.id !== id);
  return removeLinkedAssist(
    GAME,
    {
      source: "synced",
      id: goal.id,
      player_id: goal.player_id,
      period_id: goal.period_id,
      game_clock_seconds: goal.game_clock_seconds,
      created_at: goal.created_at,
    },
    { online: true }
  );
}

/** Undoes/deletes a queued goal the way the app does, then removes its linked assist. */
async function deleteQueuedGoal(id: string, online: boolean) {
  const goal = db.queued.find((row) => row.id === id);
  db.queued = db.queued.filter((row) => row.id !== id);
  return removeLinkedAssist(
    GAME,
    {
      source: "queued",
      id: goal.id,
      player_id: goal.playerId,
      period_id: goal.periodId,
      game_clock_seconds: goal.gameClockSeconds,
      created_at: goal.timestamp,
    },
    { online }
  );
}

const ids = (rows: any[]) => rows.map((row) => row.id);

beforeEach(() => {
  db.synced = [];
  db.queued = [];
  db.selectError = null;
});

describe("removeLinkedAssist", () => {
  it("(a) keeps the other goal's assist when the deleted unassisted goal has a different clock", async () => {
    db.synced = [
      syncedRow("g1", "goal", "scorer", 300, 1000),
      syncedRow("a1", "assist", "passer", 300, 1100, { goal_player_id: "scorer" }),
      syncedRow("g2", "goal", "scorer", 120, 5000),
    ];
    expect(await deleteSyncedGoal("g2")).toBe(false);
    expect(ids(db.synced)).toEqual(["g1", "a1"]);
  });

  it("(b) keeps the other goal's assist when both goals share the same clock", async () => {
    db.synced = [
      syncedRow("g1", "goal", "scorer", 300, 1000),
      syncedRow("a1", "assist", "passer", 300, 1100, { goal_player_id: "scorer" }),
      syncedRow("g2", "direct_shot_made", "scorer", 300, 5000),
    ];
    expect(await deleteSyncedGoal("g2")).toBe(false);
    expect(ids(db.synced)).toEqual(["g1", "a1"]);
  });

  it("(b) same clock, offline queue: undoing the unassisted queued goal keeps the queued assist", async () => {
    db.queued = [
      queuedRow("g1", "goal", "scorer", 300, 1000),
      queuedRow("a1", "assist", "passer", 300, 1001, { goal_player_id: "scorer" }),
      queuedRow("g2", "goal", "scorer", 300, 5000),
    ];
    expect(await deleteQueuedGoal("g2", false)).toBe(false);
    expect(ids(db.queued)).toEqual(["g1", "a1"]);
  });

  it("(b) same clock, mixed stores: undoing a queued unassisted goal keeps the synced assist", async () => {
    db.synced = [
      syncedRow("g1", "goal", "scorer", 300, 1000),
      syncedRow("a1", "assist", "passer", 300, 1100, { goal_player_id: "scorer" }),
    ];
    db.queued = [queuedRow("g2", "goal", "scorer", 300, Date.UTC(2026, 0, 1) + 5000)];
    expect(await deleteQueuedGoal("g2", true)).toBe(false);
    expect(ids(db.synced)).toEqual(["g1", "a1"]);
  });

  it("(c) deleting an assisted synced goal removes only its own assist", async () => {
    db.synced = [
      syncedRow("g1", "goal", "scorer", 300, 1000),
      syncedRow("a1", "assist", "passer", 300, 1100, { goal_player_id: "scorer" }),
      syncedRow("g2", "goal", "scorer", 300, 5000),
      syncedRow("a2", "assist", "passer", 300, 5100, { goal_player_id: "scorer" }),
    ];
    expect(await deleteSyncedGoal("g1")).toBe(true);
    expect(ids(db.synced)).toEqual(["g2", "a2"]);
  });

  it("(c) undoing an assisted queued goal removes its queued assist", async () => {
    db.queued = [
      queuedRow("g1", "five_meter_taken_made", "scorer", 300, 1000),
      queuedRow("a1", "assist", "passer", 300, 1001, { goal_player_id: "scorer" }),
    ];
    expect(await deleteQueuedGoal("g1", false)).toBe(true);
    expect(db.queued).toEqual([]);
  });

  it("(d) never removes a standalone assist without goal_player_id", async () => {
    db.synced = [
      syncedRow("g1", "goal", "scorer", 300, 1000),
      syncedRow("s1", "assist", "passer", 300, 1100, null),
      syncedRow("s2", "assist", "scorer", 300, 1200, {}),
    ];
    db.queued = [queuedRow("s3", "assist", "passer", 300, 1300, { __offline_uid: "off_x" })];
    expect(await deleteSyncedGoal("g1")).toBe(false);
    expect(ids(db.synced)).toEqual(["s1", "s2"]);
    expect(ids(db.queued)).toEqual(["s3"]);
  });

  it("removes nothing when the synced events cannot be loaded", async () => {
    db.queued = [
      queuedRow("g1", "goal", "scorer", 300, 1000),
      queuedRow("a1", "assist", "passer", 300, 1001, { goal_player_id: "scorer" }),
    ];
    db.selectError = { message: "network" };
    expect(await deleteQueuedGoal("g1", true)).toBe(false);
    expect(ids(db.queued)).toEqual(["a1"]);
  });
});
