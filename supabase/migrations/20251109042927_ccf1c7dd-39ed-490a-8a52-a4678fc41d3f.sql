-- Drop existing views first
DROP VIEW IF EXISTS vw_player_game_stats;
DROP VIEW IF EXISTS vw_player_season_totals;

-- Recreate vw_player_game_stats with five_on_six_goal_against included in goals_against
CREATE VIEW vw_player_game_stats AS
SELECT 
  p.id AS player_id,
  p.team_id,
  p.jersey_number,
  p.first_name,
  p.last_name,
  p.is_goalie,
  se.game_id,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'goal') AS goals,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'assist') AS assists,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'shot_on_goal') AS shot_on_goal,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'shot_miss') AS shot_miss,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'post_bar') AS post_bar,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'steal') AS steals,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'turnover') AS turnovers,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'off_turnover') AS off_turnover,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'block') AS blocks,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'ex_five_meter') AS ex_five_meter,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'earned_five_meter') AS earned_five_meter,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'major_foul_against') AS major_foul_against,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'goalie_ex_five_meter') AS goalie_ex_five_meter,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'five_meter_taken_made') AS five_meter_taken_made,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'five_meter_taken_miss') AS five_meter_taken_miss,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'save') AS saves,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = ANY (ARRAY['goal_against', 'five_meter_goal_against', 'five_on_six_goal_against'])) AS goals_against,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'five_meter_against') AS five_meter_against,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'five_meter_goal_against') AS five_meter_goal_against,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'five_meter_miss') AS five_meter_miss,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'five_meter_save') AS five_meter_save,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'sprint_won') AS sprint_won,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'sprint_lost') AS sprint_lost,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'ejection_shot_made') AS ejection_shot_made,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'ejection_shot_miss') AS ejection_shot_miss,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'five_on_six_blocks') AS five_on_six_blocks,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'five_on_six_steals') AS five_on_six_steals
FROM players p
LEFT JOIN stat_events se ON p.id = se.player_id
GROUP BY p.id, p.team_id, p.jersey_number, p.first_name, p.last_name, p.is_goalie, se.game_id;

-- Recreate vw_player_season_totals with five_on_six_goal_against included in goals_against
CREATE VIEW vw_player_season_totals AS
SELECT 
  p.id AS player_id,
  p.team_id,
  COUNT(DISTINCT se.game_id) AS games_played,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'goal') AS goals,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'assist') AS assists,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'steal') AS steals,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'turnover') AS turnovers,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'block') AS blocks,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'save') AS saves,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = ANY (ARRAY['goal_against', 'five_meter_goal_against', 'five_on_six_goal_against'])) AS goals_against,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'shot_on_goal') AS shot_on_goal,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'shot_miss') AS shot_miss,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'post_bar') AS post_bar,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'off_turnover') AS off_turnover,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'ex_five_meter') AS ex_drawn,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'major_foul_against') AS ex_against,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'earned_five_meter') AS five_meter_drawn,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'five_meter_taken_made') AS five_meter_taken_made,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'five_meter_taken_miss') AS five_meter_taken_miss,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'five_meter_save') AS five_meter_save,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'five_meter_goal_against') AS five_meter_goal_against,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'five_meter_miss') AS five_meter_miss,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'five_meter_against') AS five_meter_against,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'sprint_won') AS sprint_won,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'sprint_lost') AS sprint_lost,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'ejection_shot_made') AS ejection_shot_made,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'ejection_shot_miss') AS ejection_shot_miss,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'direct_shot_made') AS direct_shot_made,
  COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'direct_shot_miss') AS direct_shot_miss,
  ROUND(COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'goal')::numeric / NULLIF(COUNT(DISTINCT se.game_id), 0), 2) AS goals_pg,
  ROUND(COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'assist')::numeric / NULLIF(COUNT(DISTINCT se.game_id), 0), 2) AS assists_pg,
  ROUND(COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'steal')::numeric / NULLIF(COUNT(DISTINCT se.game_id), 0), 2) AS steals_pg,
  ROUND(COUNT(DISTINCT se.id) FILTER (WHERE se.stat_type = 'save')::numeric / NULLIF(COUNT(DISTINCT se.game_id), 0), 2) AS saves_pg
FROM players p
LEFT JOIN stat_events se ON p.id = se.player_id
GROUP BY p.id, p.team_id;