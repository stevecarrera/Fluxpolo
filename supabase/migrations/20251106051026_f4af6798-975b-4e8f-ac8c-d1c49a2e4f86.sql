-- Fix security definer view by adding security_invoker=on
DROP VIEW IF EXISTS vw_player_season_totals;

-- Recreate the view with security_invoker enabled to respect RLS
CREATE VIEW vw_player_season_totals 
WITH (security_invoker=on)
AS
SELECT 
  p.id as player_id,
  p.team_id,
  COUNT(DISTINCT se.game_id) as games_played,
  COUNT(CASE WHEN se.stat_type = 'goal' THEN 1 END) as goals,
  COUNT(CASE WHEN se.stat_type = 'assist' THEN 1 END) as assists,
  COUNT(CASE WHEN se.stat_type = 'steal' THEN 1 END) as steals,
  COUNT(CASE WHEN se.stat_type = 'turnover' THEN 1 END) as turnovers,
  COUNT(CASE WHEN se.stat_type = 'block' THEN 1 END) as blocks,
  COUNT(CASE WHEN se.stat_type = 'save' THEN 1 END) as saves,
  COUNT(CASE WHEN se.stat_type = 'goal_against' THEN 1 END) as goals_against,
  COUNT(CASE WHEN se.stat_type = 'shot_on_goal' THEN 1 END) as shot_on_goal,
  COUNT(CASE WHEN se.stat_type = 'shot_miss' THEN 1 END) as shot_miss,
  COUNT(CASE WHEN se.stat_type = 'post_bar' THEN 1 END) as post_bar,
  COUNT(CASE WHEN se.stat_type = 'off_turnover' THEN 1 END) as off_turnover,
  COUNT(CASE WHEN se.stat_type = 'ex_drawn' THEN 1 END) as ex_drawn,
  COUNT(CASE WHEN se.stat_type = 'ex_against' THEN 1 END) as ex_against,
  COUNT(CASE WHEN se.stat_type = 'five_meter_drawn' THEN 1 END) as five_meter_drawn,
  COUNT(CASE WHEN se.stat_type = 'five_meter_taken_made' THEN 1 END) as five_meter_taken_made,
  COUNT(CASE WHEN se.stat_type = 'five_meter_taken_miss' THEN 1 END) as five_meter_taken_miss,
  COUNT(CASE WHEN se.stat_type = 'five_meter_save' THEN 1 END) as five_meter_save,
  COUNT(CASE WHEN se.stat_type = 'five_meter_goal_against' THEN 1 END) as five_meter_goal_against,
  COUNT(CASE WHEN se.stat_type = 'five_meter_miss' THEN 1 END) as five_meter_miss,
  COUNT(CASE WHEN se.stat_type = 'five_meter_against' THEN 1 END) as five_meter_against,
  COUNT(CASE WHEN se.stat_type = 'sprint_won' THEN 1 END) as sprint_won,
  COUNT(CASE WHEN se.stat_type = 'sprint_lost' THEN 1 END) as sprint_lost,
  COUNT(CASE WHEN se.stat_type = 'ejection_shot_made' THEN 1 END) as ejection_shot_made,
  COUNT(CASE WHEN se.stat_type = 'ejection_shot_miss' THEN 1 END) as ejection_shot_miss,
  COUNT(CASE WHEN se.stat_type = 'direct_shot_made' THEN 1 END) as direct_shot_made,
  COUNT(CASE WHEN se.stat_type = 'direct_shot_miss' THEN 1 END) as direct_shot_miss,
  ROUND(COUNT(CASE WHEN se.stat_type = 'goal' THEN 1 END)::numeric / NULLIF(COUNT(DISTINCT se.game_id), 0), 2) as goals_pg,
  ROUND(COUNT(CASE WHEN se.stat_type = 'assist' THEN 1 END)::numeric / NULLIF(COUNT(DISTINCT se.game_id), 0), 2) as assists_pg,
  ROUND(COUNT(CASE WHEN se.stat_type = 'steal' THEN 1 END)::numeric / NULLIF(COUNT(DISTINCT se.game_id), 0), 2) as steals_pg,
  ROUND(COUNT(CASE WHEN se.stat_type = 'save' THEN 1 END)::numeric / NULLIF(COUNT(DISTINCT se.game_id), 0), 2) as saves_pg
FROM players p
LEFT JOIN stat_events se ON p.id = se.player_id
GROUP BY p.id, p.team_id;