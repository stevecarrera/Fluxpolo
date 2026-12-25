/**
 * Quick Mode routing for the scoring screen.
 *
 * Decides what happens when a stat button is tapped:
 *  - "immediate":     write the stat now, no dialogs (game clock 0).
 *  - "time_only":     ask only for the game clock, then write the stat.
 *  - "detailed_flow": run the existing Detailed Mode dialogs, untouched.
 *
 * Detailed Mode (quickMode = false) always returns "detailed_flow".
 */

export type StatRole = "field" | "goalie" | "team";

export type QuickRoute =
  | { step: "immediate"; statType: string; value?: Record<string, unknown> }
  | { step: "time_only"; statType: string }
  | { step: "detailed_flow" };

/** Goals, exclusions/ejections and penalties: the game clock is the only prompt. */
const TIME_ONLY: Record<StatRole, readonly string[]> = {
  field: [
    "goal",
    "earned_exclusion",
    "major_foul_against",
    "double_exclusion",
    "earned_five_meter",
    "five_meter_against",
    "misconduct",
    "brutality",
  ],
  goalie: ["goal", "goal_against", "goalie_ex_five_meter", "misconduct", "brutality"],
  // The "Team 5M Earned" button on the scoring screen.
  team: ["earned_five_meter"],
};

type ImmediateWrite = { statType: string; value?: Record<string, unknown> };

/**
 * One-tap stats, keyed by the button's type. Each entry is exactly what
 * Detailed Mode writes today when every optional detail is skipped.
 */
const IMMEDIATE: Record<StatRole, Record<string, ImmediateWrite>> = {
  field: {
    assist: { statType: "assist" },
    shot_miss: { statType: "shot_miss" },
    steal: { statType: "steal" },
    field_block: { statType: "field_block" },
    five_on_six_steal: { statType: "five_on_six_steal" },
    five_on_six_field_block: { statType: "five_on_six_field_block" },
    off_turnover: { statType: "off_turnover" },
    turnover: { statType: "turnover" },
    sprint_won: { statType: "sprint_won" },
    sprint_lost: { statType: "sprint_lost" },
  },
  goalie: {
    save: { statType: "save" },
    steal: { statType: "steal" },
    // Opponent's missed shot: Detailed Mode tags it miss_type "regular" even
    // when the opponent cap is skipped.
    shot_miss: { statType: "shot_miss", value: { miss_type: "regular" } },
    five_meter_save: { statType: "five_meter_save" },
    five_meter_miss: { statType: "five_meter_miss" },
    five_on_six_steal: { statType: "five_on_six_steal" },
    five_on_six_save: { statType: "five_on_six_save" },
    five_on_six_shot_miss: { statType: "five_on_six_shot_miss" },
    assist: { statType: "assist" },
    // The goalie's own missed shot. The button is named off_shot_miss, but the
    // stat every stats page and export counts (and the one Detailed Mode
    // writes for this button) is a plain "shot_miss" with no detail.
    off_shot_miss: { statType: "shot_miss" },
    turnover: { statType: "turnover" },
  },
  team: {},
};

export function routeStatTap(statType: string, role: StatRole, quickMode: boolean): QuickRoute {
  if (!quickMode) return { step: "detailed_flow" };

  if (TIME_ONLY[role].includes(statType)) {
    return { step: "time_only", statType };
  }

  const write = IMMEDIATE[role][statType];
  if (write) {
    return write.value
      ? { step: "immediate", statType: write.statType, value: { ...write.value } }
      : { step: "immediate", statType: write.statType };
  }

  // Unknown button: fall back to the existing flow rather than guess.
  return { step: "detailed_flow" };
}
