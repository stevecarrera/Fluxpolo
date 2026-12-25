-- Drop and recreate vw_player_game_stats with corrected aggregations
DROP VIEW IF EXISTS vw_player_game_stats CASCADE;

CREATE VIEW vw_player_game_stats AS
SELECT 
  p.id AS player_id,
  p.team_id,
  p.jersey_number,
  p.first_name,
  p.last_name,
  p.is_goalie,
  se.game_id,
  -- Count ALL goal types in the goals column
  COUNT(CASE WHEN se.stat_type IN ('goal', 'ejection_shot_made', 'five_meter_taken_made', 'direct_shot_made') THEN 1 END) AS goals,
  COUNT(CASE WHEN se.stat_type = 'assist' THEN 1 END) AS assists,
  -- Count ALL steal types in the steals column
  COUNT(CASE WHEN se.stat_type IN ('steal', 'five_on_six_steal') THEN 1 END) AS steals,
  COUNT(CASE WHEN se.stat_type = 'block' THEN 1 END) AS blocks,
  COUNT(CASE WHEN se.stat_type = 'turnover' THEN 1 END) AS turnovers,
  COUNT(CASE WHEN se.stat_type = 'sprint_won' THEN 1 END) AS sprint_won,
  COUNT(CASE WHEN se.stat_type = 'sprint_lost' THEN 1 END) AS sprint_lost,
  COUNT(CASE WHEN se.stat_type = 'shot_on_goal' THEN 1 END) AS shot_on_goal,
  COUNT(CASE WHEN se.stat_type = 'shot_miss' THEN 1 END) AS shot_miss,
  -- Count post/bar from the value field instead of non-existent stat_type
  COUNT(CASE WHEN se.value->>'shot_detail' = 'post_bar' THEN 1 END) AS post_bar,
  COUNT(CASE WHEN se.stat_type = 'five_meter_taken_made' THEN 1 END) AS five_meter_taken_made,
  COUNT(CASE WHEN se.stat_type = 'five_meter_taken_miss' THEN 1 END) AS five_meter_taken_miss,
  COUNT(CASE WHEN se.stat_type = 'ejection_shot_made' THEN 1 END) AS ejection_shot_made,
  COUNT(CASE WHEN se.stat_type = 'ejection_shot_miss' THEN 1 END) AS ejection_shot_miss,
  COUNT(CASE WHEN se.stat_type = 'direct_shot_made' THEN 1 END) AS direct_shot_made,
  COUNT(CASE WHEN se.stat_type = 'direct_shot_miss' THEN 1 END) AS direct_shot_miss,
  COUNT(CASE WHEN se.value->>'type' = 'earned_five_meter' THEN 1 END) AS earned_five_meter,
  COUNT(CASE WHEN se.value->>'type' = 'ex_five_meter' THEN 1 END) AS ex_five_meter,
  COUNT(CASE WHEN se.stat_type = 'off_turnover' THEN 1 END) AS off_turnover,
  COUNT(CASE WHEN se.stat_type = 'save' THEN 1 END) AS saves,
  COUNT(CASE WHEN se.stat_type = 'goal_against' THEN 1 END) AS goals_against,
  COUNT(CASE WHEN se.value->>'type' = 'five_meter_against' THEN 1 END) AS five_meter_against,
  COUNT(CASE WHEN se.stat_type = 'five_meter_save' THEN 1 END) AS five_meter_save,
  COUNT(CASE WHEN se.stat_type = 'five_meter_goal_against' THEN 1 END) AS five_meter_goal_against,
  COUNT(CASE WHEN se.value->>'miss_type' = 'five_meter_miss' THEN 1 END) AS five_meter_miss,
  COUNT(CASE WHEN se.stat_type = 'five_on_six_save' THEN 1 END) AS five_on_six_save,
  COUNT(CASE WHEN se.stat_type = 'five_on_six_goal_against' THEN 1 END) AS five_on_six_goal_against,
  COUNT(CASE WHEN se.stat_type = 'five_on_six_block' THEN 1 END) AS five_on_six_blocks,
  COUNT(CASE WHEN se.stat_type = 'five_on_six_steal' THEN 1 END) AS five_on_six_steals,
  COUNT(CASE WHEN se.stat_type = 'major_foul_against' THEN 1 END) AS major_foul_against,
  COUNT(CASE WHEN se.value->>'type' = 'goalie_ex_five_meter' THEN 1 END) AS goalie_ex_five_meter
FROM players p
LEFT JOIN stat_events se ON p.id = se.player_id
GROUP BY p.id, p.team_id, p.jersey_number, p.first_name, p.last_name, p.is_goalie, se.game_id;

-- Drop and recreate vw_player_season_totals with corrected aggregations
DROP VIEW IF EXISTS vw_player_season_totals CASCADE;

CREATE VIEW vw_player_season_totals AS
SELECT 
  p.id AS player_id,
  p.team_id,
  COUNT(DISTINCT se.game_id) AS games_played,
  -- Count ALL goal types in the goals column
  COUNT(CASE WHEN se.stat_type IN ('goal', 'ejection_shot_made', 'five_meter_taken_made', 'direct_shot_made') THEN 1 END) AS goals,
  ROUND(COUNT(CASE WHEN se.stat_type IN ('goal', 'ejection_shot_made', 'five_meter_taken_made', 'direct_shot_made') THEN 1 END)::numeric / NULLIF(COUNT(DISTINCT se.game_id), 0), 2) AS goals_pg,
  COUNT(CASE WHEN se.stat_type = 'assist' THEN 1 END) AS assists,
  ROUND(COUNT(CASE WHEN se.stat_type = 'assist' THEN 1 END)::numeric / NULLIF(COUNT(DISTINCT se.game_id), 0), 2) AS assists_pg,
  -- Count ALL steal types in the steals column
  COUNT(CASE WHEN se.stat_type IN ('steal', 'five_on_six_steal') THEN 1 END) AS steals,
  ROUND(COUNT(CASE WHEN se.stat_type IN ('steal', 'five_on_six_steal') THEN 1 END)::numeric / NULLIF(COUNT(DISTINCT se.game_id), 0), 2) AS steals_pg,
  COUNT(CASE WHEN se.stat_type = 'block' THEN 1 END) AS blocks,
  COUNT(CASE WHEN se.stat_type = 'turnover' THEN 1 END) AS turnovers,
  COUNT(CASE WHEN se.stat_type = 'sprint_won' THEN 1 END) AS sprint_won,
  COUNT(CASE WHEN se.stat_type = 'sprint_lost' THEN 1 END) AS sprint_lost,
  COUNT(CASE WHEN se.stat_type = 'shot_on_goal' THEN 1 END) AS shot_on_goal,
  COUNT(CASE WHEN se.stat_type = 'shot_miss' THEN 1 END) AS shot_miss,
  -- Count post/bar from the value field instead of non-existent stat_type
  COUNT(CASE WHEN se.value->>'shot_detail' = 'post_bar' THEN 1 END) AS post_bar,
  COUNT(CASE WHEN se.stat_type = 'off_turnover' THEN 1 END) AS off_turnover,
  COUNT(CASE WHEN se.value->>'type' = 'ex_drawn' THEN 1 END) AS ex_drawn,
  COUNT(CASE WHEN se.value->>'type' = 'five_meter_drawn' THEN 1 END) AS five_meter_drawn,
  COUNT(CASE WHEN se.stat_type = 'five_meter_taken_made' THEN 1 END) AS five_meter_taken_made,
  COUNT(CASE WHEN se.stat_type = 'five_meter_taken_miss' THEN 1 END) AS five_meter_taken_miss,
  COUNT(CASE WHEN se.stat_type = 'five_meter_save' THEN 1 END) AS five_meter_save,
  COUNT(CASE WHEN se.stat_type = 'five_meter_goal_against' THEN 1 END) AS five_meter_goal_against,
  COUNT(CASE WHEN se.value->>'miss_type' = 'five_meter_miss' THEN 1 END) AS five_meter_miss,
  COUNT(CASE WHEN se.value->>'type' = 'five_meter_against' THEN 1 END) AS five_meter_against,
  COUNT(CASE WHEN se.stat_type = 'ejection_shot_made' THEN 1 END) AS ejection_shot_made,
  COUNT(CASE WHEN se.stat_type = 'ejection_shot_miss' THEN 1 END) AS ejection_shot_miss,
  COUNT(CASE WHEN se.stat_type = 'direct_shot_made' THEN 1 END) AS direct_shot_made,
  COUNT(CASE WHEN se.stat_type = 'direct_shot_miss' THEN 1 END) AS direct_shot_miss,
  COUNT(CASE WHEN se.stat_type = 'five_on_six_save' THEN 1 END) AS five_on_six_save,
  COUNT(CASE WHEN se.stat_type = 'five_on_six_goal_against' THEN 1 END) AS five_on_six_goal_against,
  COUNT(CASE WHEN se.stat_type = 'five_on_six_block' THEN 1 END) AS five_on_six_blocks,
  COUNT(CASE WHEN se.stat_type = 'major_foul_against' THEN 1 END) AS major_foul_against,
  COUNT(CASE WHEN se.value->>'type' = 'goalie_ex_five_meter' THEN 1 END) AS goalie_ex_five_meter,
  COUNT(CASE WHEN se.stat_type = 'save' THEN 1 END) AS saves,
  ROUND(COUNT(CASE WHEN se.stat_type = 'save' THEN 1 END)::numeric / NULLIF(COUNT(DISTINCT se.game_id), 0), 2) AS saves_pg,
  COUNT(CASE WHEN se.stat_type = 'goal_against' THEN 1 END) AS goals_against
FROM players p
LEFT JOIN stat_events se ON p.id = se.player_id
GROUP BY p.id, p.team_id;