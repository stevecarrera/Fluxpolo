// Adds up per-player stat totals from event lists (queued events, or the
// offline copy of synced events) in the same columns the stats views use.

export interface QueuedStatLike {
  playerId: string;
  statType: string;
  value?: any;
  /** True for events that are already on the server (from the offline copy). */
  synced?: boolean;
}

export function emptyPlayerTotals() {
  return {
    goals: 0,
    assists: 0,
    shot_on_goal: 0,
    shot_miss: 0,
    post_bar: 0,
    steals: 0,
    turnovers: 0,
    off_turnover: 0,
    blocks: 0,
    saves: 0,
    goals_against: 0,
    five_meter_save: 0,
    five_meter_against: 0,
    five_meter_goal_against: 0,
    five_meter_miss: 0,
    five_meter_taken_made: 0,
    five_meter_taken_miss: 0,
    ejection_shot_made: 0,
    ejection_shot_miss: 0,
    direct_shot_made: 0,
    direct_shot_miss: 0,
    sprint_won: 0,
    sprint_lost: 0,
    five_on_six_blocks: 0,
    five_on_six_steals: 0,
    five_on_six_save: 0,
    five_on_six_goal_against: 0,
    goalie_ex_five_meter: 0,
    ex_five_meter: 0,
    earned_five_meter: 0,
    major_foul_against: 0,
    /** True when at least one counted event is still waiting to sync. */
    hasPending: false,
  };
}

export type PlayerTotals = ReturnType<typeof emptyPlayerTotals>;

export function aggregateStatsByPlayer(events: QueuedStatLike[]): Map<string, PlayerTotals> {
  const byPlayer = new Map<string, PlayerTotals>();
  const totalsFor = (playerId: string) => {
    if (!byPlayer.has(playerId)) byPlayer.set(playerId, emptyPlayerTotals());
    return byPlayer.get(playerId)!;
  };

  for (const ps of events) {
    const totals = totalsFor(ps.playerId);
    const statType = ps.statType;
    if (!ps.synced) totals.hasPending = true;

    // Count goals
    if (['goal', 'ejection_shot_made', 'five_meter_taken_made', 'direct_shot_made'].includes(statType)) {
      totals.goals += 1;
    }

    // Count assists from value field
    if (ps.value?.assist_player_id) {
      const assistTotals = totalsFor(ps.value.assist_player_id);
      assistTotals.assists += 1;
      if (!ps.synced) assistTotals.hasPending = true;
    }

    // Count direct assist stat events
    if (statType === 'assist') totals.assists += 1;

    if (statType === 'save') totals.saves += 1;
    if (statType === 'goal_against') totals.goals_against += 1;
    if (statType === 'steal') totals.steals += 1;
    if (statType === 'five_on_six_steal') totals.five_on_six_steals += 1;
    if (statType === 'field_block') totals.blocks += 1;
    if (statType === 'five_on_six_field_block') totals.five_on_six_blocks += 1;
    if (statType === 'turnover') totals.turnovers += 1;
    if (statType === 'off_turnover') totals.off_turnover += 1;
    if (statType === 'shot_on_goal') totals.shot_on_goal += 1;

    // Count all miss types in shot_miss (except five_meter_taken_miss which has its own column)
    if (statType === 'shot_miss') totals.shot_miss += 1;
    if (statType === 'ejection_shot_miss') {
      totals.ejection_shot_miss += 1;
      totals.shot_miss += 1;
    }
    if (statType === 'direct_shot_miss') {
      totals.direct_shot_miss += 1;
      totals.shot_miss += 1;
    }

    // Count post/bar from ANY miss type
    if (['shot_miss', 'direct_shot_miss', 'ejection_shot_miss'].includes(statType) && ps.value?.shot_detail === 'post_bar') {
      totals.post_bar += 1;
    }

    if (statType === 'earned_exclusion') totals.ex_five_meter += 1;
    if (statType === 'earned_five_meter') totals.earned_five_meter += 1;
    if (statType === 'five_meter_against') totals.five_meter_against += 1;
    if (statType === 'major_foul_against') totals.major_foul_against += 1;
    if (statType === 'misconduct' || statType === 'brutality') totals.major_foul_against += 1;
    if (statType === 'five_meter_taken_made') totals.five_meter_taken_made += 1;
    if (statType === 'five_meter_taken_miss') totals.five_meter_taken_miss += 1;
    if (statType === 'five_meter_save') totals.five_meter_save += 1;
    if (statType === 'five_meter_miss') totals.five_meter_miss += 1;
    if (statType === 'five_meter_goal_against') totals.five_meter_goal_against += 1;
    if (statType === 'ejection_shot_made') totals.ejection_shot_made += 1;
    if (statType === 'direct_shot_made') totals.direct_shot_made += 1;
    if (statType === 'sprint_won') totals.sprint_won += 1;
    if (statType === 'sprint_lost') totals.sprint_lost += 1;
    if (statType === 'five_on_six_save') totals.five_on_six_save += 1;
    if (statType === 'five_on_six_goal_against') totals.five_on_six_goal_against += 1;
    if (statType === 'goalie_ex_five_meter') totals.goalie_ex_five_meter += 1;
  }

  return byPlayer;
}

/**
 * A full stats row for a player built only from events, matching the stats
 * view: saves include 5-on-6 saves; 5-meter saves and the 5-meter / 5-on-6
 * goals against stay in their own columns, which the tables add up themselves.
 */
export function totalsToViewRow(totals: PlayerTotals) {
  const { hasPending, ...columns } = totals;
  return {
    ...columns,
    saves: totals.saves + totals.five_on_six_save,
    goals_against: totals.goals_against,
  };
}
