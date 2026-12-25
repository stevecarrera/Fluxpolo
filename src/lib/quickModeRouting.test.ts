import { describe, expect, it } from "vitest";
import { routeStatTap } from "./quickModeRouting";

const FIELD_BUTTONS = [
  "goal", "assist", "shot_miss", "earned_exclusion", "earned_five_meter",
  "steal", "field_block", "major_foul_against", "double_exclusion", "five_meter_against",
  "misconduct", "brutality", "five_on_six_steal", "five_on_six_field_block",
  "off_turnover", "turnover", "sprint_won", "sprint_lost",
];

const GOALIE_BUTTONS = [
  "save", "steal", "shot_miss", "goal_against", "goalie_ex_five_meter",
  "five_meter_save", "five_meter_miss", "misconduct", "brutality",
  "five_on_six_steal", "five_on_six_save", "five_on_six_shot_miss",
  "goal", "assist", "off_shot_miss", "turnover",
];

describe("routeStatTap — Detailed Mode", () => {
  it("returns the existing flow for every field button", () => {
    for (const type of FIELD_BUTTONS) {
      expect(routeStatTap(type, "field", false)).toEqual({ step: "detailed_flow" });
    }
  });

  it("returns the existing flow for every goalie button", () => {
    for (const type of GOALIE_BUTTONS) {
      expect(routeStatTap(type, "goalie", false)).toEqual({ step: "detailed_flow" });
    }
  });

  it("returns the existing flow for Team 5M Earned", () => {
    expect(routeStatTap("earned_five_meter", "team", false)).toEqual({ step: "detailed_flow" });
  });
});

describe("routeStatTap — Quick Mode", () => {
  it("asks only for the clock on goals (field and goalie)", () => {
    expect(routeStatTap("goal", "field", true)).toEqual({ step: "time_only", statType: "goal" });
    expect(routeStatTap("goal", "goalie", true)).toEqual({ step: "time_only", statType: "goal" });
  });

  it("asks only for the clock on goals against", () => {
    expect(routeStatTap("goal_against", "goalie", true)).toEqual({
      step: "time_only",
      statType: "goal_against",
    });
  });

  it("asks only for the clock on exclusions and ejections", () => {
    for (const type of ["earned_exclusion", "major_foul_against", "double_exclusion"]) {
      expect(routeStatTap(type, "field", true)).toEqual({ step: "time_only", statType: type });
    }
    expect(routeStatTap("goalie_ex_five_meter", "goalie", true)).toEqual({
      step: "time_only",
      statType: "goalie_ex_five_meter",
    });
  });

  it("asks only for the clock on penalties, including Team 5M Earned", () => {
    for (const type of ["earned_five_meter", "five_meter_against", "misconduct", "brutality"]) {
      expect(routeStatTap(type, "field", true)).toEqual({ step: "time_only", statType: type });
    }
    for (const type of ["misconduct", "brutality"]) {
      expect(routeStatTap(type, "goalie", true)).toEqual({ step: "time_only", statType: type });
    }
    expect(routeStatTap("earned_five_meter", "team", true)).toEqual({
      step: "time_only",
      statType: "earned_five_meter",
    });
  });

  it("logs field misses, steals, blocks, turnovers and sprints in one tap with no detail", () => {
    const oneTap = [
      "assist", "shot_miss", "steal", "field_block", "five_on_six_steal",
      "five_on_six_field_block", "off_turnover", "turnover", "sprint_won", "sprint_lost",
    ];
    for (const type of oneTap) {
      expect(routeStatTap(type, "field", true)).toEqual({ step: "immediate", statType: type });
    }
  });

  it("logs goalie saves, steals, misses and turnovers in one tap with no opponent cap", () => {
    const oneTap = [
      "save", "steal", "five_meter_save", "five_meter_miss", "five_on_six_steal",
      "five_on_six_save", "five_on_six_shot_miss", "assist", "turnover",
    ];
    for (const type of oneTap) {
      expect(routeStatTap(type, "goalie", true)).toEqual({ step: "immediate", statType: type });
    }
  });

  it("writes a goalie's opponent miss the same way Detailed Mode does when the cap is skipped", () => {
    expect(routeStatTap("shot_miss", "goalie", true)).toEqual({
      step: "immediate",
      statType: "shot_miss",
      value: { miss_type: "regular" },
    });
  });

  it("writes a goalie's own missed shot as the shot_miss stat the stats pages count", () => {
    expect(routeStatTap("off_shot_miss", "goalie", true)).toEqual({
      step: "immediate",
      statType: "shot_miss",
    });
  });

  it("covers every button on both pads (nothing falls back to the detailed flow)", () => {
    for (const type of FIELD_BUTTONS) {
      expect(routeStatTap(type, "field", true).step).not.toBe("detailed_flow");
    }
    for (const type of GOALIE_BUTTONS) {
      expect(routeStatTap(type, "goalie", true).step).not.toBe("detailed_flow");
    }
  });

  it("falls back to the existing flow for a button it does not know", () => {
    expect(routeStatTap("mystery_stat", "field", true)).toEqual({ step: "detailed_flow" });
    expect(routeStatTap("goal_against", "field", true)).toEqual({ step: "detailed_flow" });
  });
});
