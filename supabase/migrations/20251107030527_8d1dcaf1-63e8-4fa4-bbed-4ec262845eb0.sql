-- Fix missing direct_shot_made in period scores calculation
DROP VIEW IF EXISTS vw_period_scores_calculated;

CREATE OR REPLACE VIEW vw_period_scores_calculated 
WITH (security_invoker = true) AS
SELECT 
  p.id as period_id,
  p.game_id,
  p.period_number,
  -- Team score: count ALL team goal types including direct shots
  COALESCE(
    (SELECT COUNT(*) 
     FROM stat_events se 
     WHERE se.period_id = p.id 
     AND se.stat_type IN ('goal', 'ejection_shot_made', 'five_meter_taken_made', 'direct_shot_made')
    ), 0
  ) as team_score,
  -- Opponent score: count goals against
  COALESCE(
    (SELECT COUNT(*) 
     FROM stat_events se 
     WHERE se.period_id = p.id 
     AND se.stat_type IN ('goal_against', 'five_meter_goal_against', 'five_on_six_goal_against')
    ), 0
  ) as opponent_score
FROM periods p;