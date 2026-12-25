import { describe, it, expect } from "vitest";
import {
  computeCumulativePeriodScores,
  countPendingForGames,
  isNetworkError,
  isOfflinePeriodId,
  mergePendingPeriods,
  mergeStatEvents,
  mergeTimeouts,
  pendingStatToRow,
  pendingTimeoutToRow,
  remapPeriodId,
  replacePeriodInList,
  sortByQueuedAt,
} from "./offlineMerge";

const queued = (over: Partial<Parameters<typeof pendingStatToRow>[0]> = {}) =>
  pendingStatToRow({
    id: "q1",
    gameId: "g1",
    periodId: "p1",
    playerId: "pl1",
    statType: "goal",
    gameClockSeconds: 300,
    value: { __offline_uid: "off_q1" },
    timestamp: 1_700_000_000_000,
    ...over,
  });

describe("mergeStatEvents", () => {
  const synced = [
    { id: "s1", period_id: "p1", player_id: "pl1", stat_type: "goal", game_clock_seconds: 400, value: null },
    { id: "s2", period_id: "p1", player_id: "pl2", stat_type: "goal_against", game_clock_seconds: 350, value: { opponent_cap_number: 7 } },
  ];

  it("keeps cached synced events and adds queued offline events", () => {
    const merged = mergeStatEvents(synced, [queued()]);
    expect(merged.map((e) => e.id)).toEqual(["s1", "s2", "pending-q1"]);
  });

  it("drops a queued event whose __offline_uid is already on a synced row", () => {
    const alreadySynced = { id: "s3", period_id: "p1", player_id: "pl1", stat_type: "goal", game_clock_seconds: 300, value: { __offline_uid: "off_q1" } };
    const merged = mergeStatEvents([...synced, alreadySynced], [queued()]);
    expect(merged.map((e) => e.id)).toEqual(["s1", "s2", "s3"]);
  });

  it("keeps two back-to-back queued events that share player, type and clock", () => {
    const merged = mergeStatEvents(synced, [
      queued({ id: "q1", value: { __offline_uid: "off_q1" } }),
      queued({ id: "q2", value: { __offline_uid: "off_q2" } }),
    ]);
    expect(merged).toHaveLength(4);
  });

  it("does not list the same row twice when ids or uids repeat", () => {
    const merged = mergeStatEvents([synced[0], synced[0]], [queued(), queued()]);
    expect(merged.map((e) => e.id)).toEqual(["s1", "pending-q1"]);
  });

  it("keeps legacy queued events that have no uid", () => {
    const merged = mergeStatEvents(synced, [queued({ id: 1700000000123, value: null })]);
    expect(merged.map((e) => e.id)).toEqual(["s1", "s2", "pending-1700000000123"]);
  });
});

describe("mergeTimeouts", () => {
  const synced = [
    { id: "t1", period_id: "p1", team_type: "team", timeout_type: "full", game_clock_seconds: 200 },
  ];
  const queuedTimeout = (over: Partial<Parameters<typeof pendingTimeoutToRow>[0]> = {}) =>
    pendingTimeoutToRow({
      id: "qt1",
      gameId: "g1",
      periodId: "p1",
      teamType: "opponent",
      timeoutType: "thirty_second",
      gameClockSeconds: 100,
      timestamp: 1_700_000_000_000,
      ...over,
    });

  it("adds queued timeouts to cached synced ones", () => {
    const merged = mergeTimeouts(synced, [queuedTimeout()]);
    expect(merged.map((t) => t.id)).toEqual(["t1", "pending-timeout-qt1"]);
  });

  it("drops a queued timeout that matches a synced one on the exact tuple", () => {
    const merged = mergeTimeouts(synced, [
      queuedTimeout({ teamType: "team", timeoutType: "full", gameClockSeconds: 200 }),
    ]);
    expect(merged.map((t) => t.id)).toEqual(["t1"]);
  });

  it("keeps a queued timeout that differs in any part of the tuple", () => {
    const merged = mergeTimeouts(synced, [
      queuedTimeout({ teamType: "team", timeoutType: "full", gameClockSeconds: 200, periodId: "p2" }),
    ]);
    expect(merged).toHaveLength(2);
  });
});

describe("computeCumulativePeriodScores", () => {
  const periods = [
    { id: "p2", period_number: 2 },
    { id: "p1", period_number: 1 },
  ];

  it("counts cached synced goals together with queued goals, cumulatively", () => {
    const events = mergeStatEvents(
      [
        { id: "s1", period_id: "p1", stat_type: "goal", value: null },
        { id: "s2", period_id: "p1", stat_type: "five_meter_taken_made", value: null },
        { id: "s3", period_id: "p1", stat_type: "goal_against", value: null },
        { id: "s4", period_id: "p1", stat_type: "assist", value: null },
      ],
      [
        queued({ id: "q1", periodId: "p2", statType: "ejection_shot_made", value: { __offline_uid: "a" } }),
        queued({ id: "q2", periodId: "p2", statType: "five_on_six_goal_against", value: { __offline_uid: "b" } }),
      ],
    );

    expect(computeCumulativePeriodScores(periods, events)).toEqual([
      { period_id: "p1", period_number: 1, team_score: 2, opponent_score: 1 },
      { period_id: "p2", period_number: 2, team_score: 3, opponent_score: 2 },
    ]);
  });
});

describe("temporary period ids", () => {
  it("recognises only offline period ids", () => {
    expect(isOfflinePeriodId("offline-period-123")).toBe(true);
    expect(isOfflinePeriodId("0e3183d0-d292-4a8b-a822-3988ee00ab5c")).toBe(false);
    expect(isOfflinePeriodId(null)).toBe(false);
  });

  it("remaps only the queued items recorded in the temporary period", () => {
    const items = [
      { id: "a", periodId: "offline-period-x" },
      { id: "b", periodId: "real-q4" },
      { id: "c", periodId: "offline-period-x" },
      { id: "d", periodId: "offline-period-y" },
    ];
    const { items: next, changed } = remapPeriodId(items, "offline-period-x", "real-ot1");
    expect(changed).toBe(2);
    expect(next.map((i) => i.periodId)).toEqual(["real-ot1", "real-q4", "real-ot1", "offline-period-y"]);
    expect(items[0].periodId).toBe("offline-period-x"); // input untouched
  });

  it("swaps the temporary period for the real one without duplicates", () => {
    const list = [
      { id: "q4", period_number: 4 },
      { id: "offline-period-x", period_number: 5 },
    ];
    const next = replacePeriodInList(list, "offline-period-x", { id: "real-ot1", period_number: 5 });
    expect(next).toEqual([
      { id: "q4", period_number: 4 },
      { id: "real-ot1", period_number: 5 },
    ]);
    // Applying it again changes nothing
    expect(replacePeriodInList(next, "offline-period-x", { id: "real-ot1", period_number: 5 })).toEqual(next);
  });

  it("keeps a period started offline in the list until it exists on the server", () => {
    const server = [{ id: "q4", game_id: "g1", period_number: 4, created_at: "2026-01-01T00:00:00.000Z" }];
    const pending = [
      { id: "offline-period-x", gameId: "g1", periodNumber: 5, timestamp: 1 },
      { id: "offline-period-z", gameId: "other", periodNumber: 5, timestamp: 1 },
    ];
    expect(mergePendingPeriods(server, pending, "g1").map((p) => p.id)).toEqual(["q4", "offline-period-x"]);

    const withRealOt = [...server, { id: "real-ot1", game_id: "g1", period_number: 5, created_at: "2026-01-01T00:00:00.000Z" }];
    expect(mergePendingPeriods(withRealOt, pending, "g1").map((p) => p.id)).toEqual(["q4", "real-ot1"]);
  });
});

describe("countPendingForGames", () => {
  it("counts queued stats, timeouts and periods of the selected games only", () => {
    const queues = {
      stats: [{ gameId: "g1" }, { gameId: "g1" }, { gameId: "g2" }],
      timeouts: [{ gameId: "g1" }, { gameId: "g3" }],
      periods: [{ gameId: "g2" }],
    };
    expect(countPendingForGames(["g1"], queues)).toBe(3);
    expect(countPendingForGames(["g1", "g2"], queues)).toBe(5);
    expect(countPendingForGames([], queues)).toBe(0);
  });
});

describe("isNetworkError", () => {
  it("treats fetch failures as network errors and database errors as real errors", () => {
    expect(isNetworkError({ message: "TypeError: Failed to fetch" })).toBe(true);
    expect(isNetworkError({ code: "23505", message: "duplicate key value" })).toBe(false);
    expect(isNetworkError({ code: "42501", message: "new row violates row-level security policy" })).toBe(false);
  });
});

describe("sortByQueuedAt", () => {
  it("returns queued items in recording order regardless of their random ids", () => {
    const items = [
      { id: "f3", timestamp: 300 },
      { id: "a1", timestamp: 100 },
      { id: "c2", timestamp: 200 },
    ];
    expect(sortByQueuedAt(items).map((i) => i.id)).toEqual(["a1", "c2", "f3"]);
    expect(items[0].id).toBe("f3"); // input untouched
  });
});
