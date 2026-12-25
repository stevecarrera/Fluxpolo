/** True if the player is a rostered goalie OR recorded any goalie stats (stand-in goalie). */
export function playedGoalie(s: any, isGoalie?: boolean): boolean {
  const flag = isGoalie ?? s?.is_goalie ?? s?.players?.is_goalie;
  if (flag) return true;
  const n = (v: any) => Number(v) || 0;
  return (
    n(s?.saves) + n(s?.goals_against) + n(s?.five_meter_save) + n(s?.five_meter_goal_against) +
    n(s?.five_on_six_save) + n(s?.five_on_six_goal_against)
  ) > 0;
}

/**
 * True if the player recorded any field (non-goalie) stats.
 *
 * Only stat types that exist solely on the field-player pad count here.
 * `steal`, `turnover`, `shot_miss` and `five_on_six_steal` are excluded
 * because the goalie pad records them too (a goalie "Missed Shot" is an
 * opponent miss, not the goalie's own shot), so they would make every
 * active goalie look like a field player.
 */
export function hasFieldStats(s: any): boolean {
  const n = (v: any) => Number(v) || 0;
  return (
    n(s?.goals) + n(s?.assists) + n(s?.blocks) +
    n(s?.shot_on_goal) + n(s?.post_bar) + n(s?.off_turnover) +
    n(s?.ex_five_meter) + n(s?.earned_five_meter) + n(s?.five_meter_taken_made) +
    n(s?.five_meter_taken_miss) + n(s?.ejection_shot_made) + n(s?.ejection_shot_miss) +
    n(s?.direct_shot_made) + n(s?.direct_shot_miss) + n(s?.sprint_won) + n(s?.sprint_lost) +
    n(s?.five_on_six_blocks) + n(s?.major_foul_against) +
    n(s?.five_meter_against) + n(s?.off_shot_miss)
  ) > 0;
}

/**
 * Field table membership: everyone who is not a goalie, plus stand-in goalies
 * who also played the field this game (their field stats stay in the field table).
 */
export function playedField(s: any, isGoalie?: boolean): boolean {
  return !playedGoalie(s, isGoalie) || hasFieldStats(s);
}
