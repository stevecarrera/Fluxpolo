-- Add new stat types for granular tracking
-- No table changes needed, just documenting new stat_type values:
-- 'earned_exclusion' - When player draws an exclusion on opponent
-- 'earned_five_meter' - When player earns a 5-meter penalty
-- 'five_meter_against' - When opponent earns 5-meter against goalie

-- Update the view to include the new stat types
CREATE OR REPLACE VIEW vw_player_season_totals AS
SELECT 
  p.id as player_id,
  p.team_id,
  COUNT(DISTINCT se.game_id) as games_played,
  COALESCE(SUM(CASE WHEN se.stat_type = 'goal' THEN 1 ELSE 0 END), 0) as goals,
  COALESCE(SUM(CASE WHEN se.stat_type = 'assist' THEN 1 ELSE 0 END), 0) as assists,
  COALESCE(SUM(CASE WHEN se.stat_type = 'steal' THEN 1 ELSE 0 END), 0) as steals,
  COALESCE(SUM(CASE WHEN se.stat_type = 'turnover' THEN 1 ELSE 0 END), 0) as turnovers,
  COALESCE(SUM(CASE WHEN se.stat_type = 'field_block' THEN 1 ELSE 0 END), 0) as blocks,
  COALESCE(SUM(CASE WHEN se.stat_type = 'save' THEN 1 ELSE 0 END), 0) as saves,
  COALESCE(SUM(CASE WHEN se.stat_type = 'goal_against' THEN 1 ELSE 0 END), 0) as goals_against,
  COALESCE(SUM(CASE WHEN se.stat_type = 'shot_on_goal' THEN 1 ELSE 0 END), 0) as shot_on_goal,
  COALESCE(SUM(CASE WHEN se.stat_type = 'shot_miss' THEN 1 ELSE 0 END), 0) as shot_miss,
  COALESCE(SUM(CASE WHEN se.stat_type = 'post_bar' THEN 1 ELSE 0 END), 0) as post_bar,
  COALESCE(SUM(CASE WHEN se.stat_type = 'off_turnover' THEN 1 ELSE 0 END), 0) as off_turnover,
  COALESCE(SUM(CASE WHEN se.stat_type = 'earned_exclusion' THEN 1 ELSE 0 END), 0) as ex_drawn,
  COALESCE(SUM(CASE WHEN se.stat_type = 'major_foul_against' THEN 1 ELSE 0 END), 0) as ex_against,
  COALESCE(SUM(CASE WHEN se.stat_type = 'earned_five_meter' THEN 1 ELSE 0 END), 0) as five_meter_drawn,
  COALESCE(SUM(CASE WHEN se.stat_type = 'five_meter_taken_made' THEN 1 ELSE 0 END), 0) as five_meter_taken_made,
  COALESCE(SUM(CASE WHEN se.stat_type = 'five_meter_taken_miss' THEN 1 ELSE 0 END), 0) as five_meter_taken_miss,
  COALESCE(SUM(CASE WHEN se.stat_type = 'five_meter_save' THEN 1 ELSE 0 END), 0) as five_meter_save,
  COALESCE(SUM(CASE WHEN se.stat_type = 'five_meter_goal_against' THEN 1 ELSE 0 END), 0) as five_meter_goal_against,
  COALESCE(SUM(CASE WHEN se.stat_type = 'five_meter_miss' THEN 1 ELSE 0 END), 0) as five_meter_miss,
  COALESCE(SUM(CASE WHEN se.stat_type = 'five_meter_against' THEN 1 ELSE 0 END), 0) as five_meter_against,
  COALESCE(SUM(CASE WHEN se.stat_type = 'sprint_won' THEN 1 ELSE 0 END), 0) as sprint_won,
  COALESCE(SUM(CASE WHEN se.stat_type = 'sprint_lost' THEN 1 ELSE 0 END), 0) as sprint_lost,
  COALESCE(SUM(CASE WHEN se.stat_type = 'ejection_shot_made' THEN 1 ELSE 0 END), 0) as ejection_shot_made,
  COALESCE(SUM(CASE WHEN se.stat_type = 'ejection_shot_miss' THEN 1 ELSE 0 END), 0) as ejection_shot_miss,
  ROUND(COALESCE(SUM(CASE WHEN se.stat_type = 'goal' THEN 1 ELSE 0 END), 0)::numeric / NULLIF(COUNT(DISTINCT se.game_id), 0), 2) as goals_pg,
  ROUND(COALESCE(SUM(CASE WHEN se.stat_type = 'assist' THEN 1 ELSE 0 END), 0)::numeric / NULLIF(COUNT(DISTINCT se.game_id), 0), 2) as assists_pg,
  ROUND(COALESCE(SUM(CASE WHEN se.stat_type = 'steal' THEN 1 ELSE 0 END), 0)::numeric / NULLIF(COUNT(DISTINCT se.game_id), 0), 2) as steals_pg,
  ROUND(COALESCE(SUM(CASE WHEN se.stat_type = 'save' THEN 1 ELSE 0 END), 0)::numeric / NULLIF(COUNT(DISTINCT se.game_id), 0), 2) as saves_pg
FROM players p
LEFT JOIN stat_events se ON p.id = se.player_id
WHERE p.active = true
GROUP BY p.id, p.team_id;