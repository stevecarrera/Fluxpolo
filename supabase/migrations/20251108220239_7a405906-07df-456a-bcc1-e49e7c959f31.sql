-- Drop the existing view
DROP VIEW IF EXISTS vw_player_game_stats;

-- Recreate the view with fixes for exclusions drawn and shot miss types
CREATE OR REPLACE VIEW vw_player_game_stats AS
SELECT 
  p.id AS player_id,
  p.team_id,
  p.jersey_number,
  p.first_name,
  p.last_name,
  p.is_goalie,
  se.game_id,
  COUNT(CASE WHEN se.stat_type IN ('goal', 'ejection_shot_made', 'five_meter_taken_made', 'direct_shot_made') THEN 1 END) AS goals,
  COUNT(CASE WHEN se.stat_type = 'assist' THEN 1 END) AS assists,
  COUNT(CASE WHEN se.stat_type = 'shot_on_goal' THEN 1 END) AS shot_on_goal,
  COUNT(CASE WHEN se.stat_type IN ('shot_miss', 'direct_shot_miss', 'ejection_shot_miss') THEN 1 END) AS shot_miss,
  COUNT(CASE WHEN se.stat_type = 'post_bar' THEN 1 END) AS post_bar,
  COUNT(CASE WHEN se.stat_type = 'steal' THEN 1 END) AS steals,
  COUNT(CASE WHEN se.stat_type = 'turnover' THEN 1 END) AS turnovers,
  COUNT(CASE WHEN se.stat_type = 'off_turnover' THEN 1 END) AS off_turnover,
  COUNT(CASE WHEN se.stat_type = 'block' THEN 1 END) AS blocks,
  COUNT(CASE WHEN se.stat_type IN ('earned_exclusion', 'major_foul_against', 'goalie_ex_five_meter') THEN 1 END) AS ex_five_meter,
  COUNT(CASE WHEN se.stat_type = 'earned_five_meter' THEN 1 END) AS earned_five_meter,
  COUNT(CASE WHEN se.stat_type = 'major_foul_against' THEN 1 END) AS major_foul_against,
  COUNT(CASE WHEN se.stat_type = 'five_meter_taken_made' THEN 1 END) AS five_meter_taken_made,
  COUNT(CASE WHEN se.stat_type = 'five_meter_taken_miss' THEN 1 END) AS five_meter_taken_miss,
  COUNT(CASE WHEN se.stat_type = 'ejection_shot_made' THEN 1 END) AS ejection_shot_made,
  COUNT(CASE WHEN se.stat_type = 'ejection_shot_miss' THEN 1 END) AS ejection_shot_miss,
  COUNT(CASE WHEN se.stat_type = 'sprint_won' THEN 1 END) AS sprint_won,
  COUNT(CASE WHEN se.stat_type = 'sprint_lost' THEN 1 END) AS sprint_lost,
  COUNT(CASE WHEN se.stat_type = 'five_on_six_block' THEN 1 END) AS five_on_six_blocks,
  COUNT(CASE WHEN se.stat_type = 'five_on_six_steal' THEN 1 END) AS five_on_six_steals,
  COUNT(CASE WHEN se.stat_type = 'save' THEN 1 END) AS saves,
  COUNT(CASE WHEN se.stat_type = 'goal_against' THEN 1 END) AS goals_against,
  COUNT(CASE WHEN se.stat_type = 'five_meter_against' THEN 1 END) AS five_meter_against,
  COUNT(CASE WHEN se.stat_type = 'five_meter_goal_against' THEN 1 END) AS five_meter_goal_against,
  COUNT(CASE WHEN se.stat_type = 'five_meter_miss' THEN 1 END) AS five_meter_miss,
  COUNT(CASE WHEN se.stat_type = 'five_meter_save' THEN 1 END) AS five_meter_save,
  COUNT(CASE WHEN se.stat_type = 'goalie_ex_five_meter' THEN 1 END) AS goalie_ex_five_meter
FROM players p
LEFT JOIN stat_events se ON p.id = se.player_id
GROUP BY p.id, p.team_id, p.jersey_number, p.first_name, p.last_name, p.is_goalie, se.game_id;