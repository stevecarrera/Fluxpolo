import { describe, it, expect } from "vitest";
import { findLinkedAssist, isGoalStat, pickMostRecent } from "./eventLinks";

describe("isGoalStat", () => {
  it("treats the four goal types as goals and nothing else", () => {
    for (const t of ["goal", "ejection_shot_made", "five_meter_taken_made", "direct_shot_made"]) {
      expect(isGoalStat(t)).toBe(true);
    }
    expect(isGoalStat("assist")).toBe(false);
    expect(isGoalStat("goal_against")).toBe(false);
  });
});

describe("findLinkedAssist", () => {
  const goalAt = (key: string, clock: number | null, time: number | null, player = "scorer", period = "q2") => ({
    key,
    player_id: player,
    period_id: period,
    game_clock_seconds: clock,
    time,
  });
  const assistAt = (
    key: string,
    clock: number | null,
    time: number | null,
    goalPlayer: string | null = "scorer",
    period = "q2"
  ) => ({
    key,
    period_id: period,
    game_clock_seconds: clock,
    time,
    value: goalPlayer ? { goal_player_id: goalPlayer } : null,
  });

  it("(a) does not take the assist of the same player's other goal at a different clock", () => {
    const assisted = goalAt("g1", 300, 1000);
    const unassisted = goalAt("g2", 120, 5000);
    const assists = [assistAt("a1", 300, 1001)];
    // unassisted goal already deleted before the lookup
    expect(findLinkedAssist(unassisted, [assisted], assists)).toBeNull();
    // and also while it is still in the list
    expect(findLinkedAssist(unassisted, [assisted, unassisted], assists)).toBeNull();
  });

  it("(b) does not take the assist of the same player's other goal at the same clock", () => {
    const assisted = goalAt("g1", 300, 1000);
    const assists = [assistAt("a1", 300, 1001)];
    // unassisted goal recorded after the assisted one
    expect(findLinkedAssist(goalAt("g2", 300, 5000), [assisted], assists)).toBeNull();
    // unassisted goal recorded before the assisted one
    expect(findLinkedAssist(goalAt("g0", 300, 500), [assisted], assists)).toBeNull();
    // a goal queued offline next to a synced assisted goal
    expect(findLinkedAssist(goalAt("queued:9", 300, 9000), [assisted], assists)).toBeNull();
  });

  it("(c) still returns the goal's own assist", () => {
    const g1 = goalAt("g1", 300, 1000);
    const g2 = goalAt("g2", 300, 5000);
    const assists = [assistAt("a1", 300, 1001), assistAt("a2", 300, 5001)];
    expect(findLinkedAssist(g1, [g1, g2], assists)?.key).toBe("a1");
    expect(findLinkedAssist(g2, [g1, g2], assists)?.key).toBe("a2");
    // goal already deleted before the lookup
    expect(findLinkedAssist(g2, [g1], assists)?.key).toBe("a2");
    expect(findLinkedAssist(g1, [g2], assists)?.key).toBe("a1");
    // goal and assist written in the same millisecond
    expect(findLinkedAssist(goalAt("g3", 60, 7000), [], [assistAt("a3", 60, 7000)])?.key).toBe("a3");
  });

  it("(d) never returns a standalone assist without goal_player_id", () => {
    const goal = goalAt("g1", 300, 1000);
    const standalone = [assistAt("s1", 300, 1001, null), { ...assistAt("s2", 300, 1002), value: {} }];
    expect(findLinkedAssist(goal, [goal], standalone)).toBeNull();
  });

  it("ignores assists for another scorer, another period or another clock", () => {
    const goal = goalAt("g1", 300, 1000);
    const assists = [
      assistAt("other-period", 300, 1001, "scorer", "q1"),
      assistAt("other-scorer", 300, 1001, "someone"),
      assistAt("other-clock", 298, 1001),
    ];
    expect(findLinkedAssist(goal, [goal], assists)).toBeNull();
  });

  it("treats a missing game clock as 0", () => {
    const goal = goalAt("g1", null, 1000);
    expect(findLinkedAssist(goal, [goal], [assistAt("a1", 0, 1001)])?.key).toBe("a1");
  });

  it("pairs in creation order when timestamps are missing", () => {
    const g1 = goalAt("g1", 300, null);
    const g2 = goalAt("g2", 300, null);
    const assists = [assistAt("a1", 300, null)];
    expect(findLinkedAssist(g1, [g1, g2], assists)?.key).toBe("a1");
    expect(findLinkedAssist(g2, [g1, g2], assists)).toBeNull();
  });

  it("gives each assist to at most one goal", () => {
    const g1 = goalAt("g1", 300, 1000);
    const assists = [assistAt("a1", 300, 1001), assistAt("dup", 300, 1002)];
    expect(findLinkedAssist(g1, [g1], assists)?.key).toBe("a1");
  });
});

describe("pickMostRecent", () => {
  it("picks the latest action across synced and queued stats and timeouts", () => {
    const actions = [
      { kind: "queuedStat", time: 1000 },
      { kind: "syncedTimeout", time: 4000 },
      null,
      { kind: "syncedStat", time: 3000 },
      { kind: "queuedTimeout", time: 2000 },
    ];
    expect(pickMostRecent(actions)?.kind).toBe("syncedTimeout");
  });

  it("does not prefer a queued action over a newer synced one", () => {
    expect(
      pickMostRecent([{ kind: "queuedStat", time: 1000 }, { kind: "syncedStat", time: 5000 }])?.kind
    ).toBe("syncedStat");
  });

  it("returns null when there is nothing to undo", () => {
    expect(pickMostRecent([null, undefined])).toBeNull();
  });
});
