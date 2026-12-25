-- Fix period scores to calculate CUMULATIVE scores across all periods
DROP VIEW IF EXISTS vw_period_scores_calculated;

CREATE OR REPLACE VIEW vw_period_scores_calculated 
WITH (security_invoker = true) AS
SELECT 
  p.id as period_id,
  p.game_id,
  p.period_number,
  -- Team score: CUMULATIVE count from all periods up to and including this one
  COALESCE(
    (SELECT COUNT(*) 
     FROM stat_events se 
     JOIN periods p2 ON p2.id = se.period_id
     WHERE p2.game_id = p.game_id 
     AND p2.period_number <= p.period_number
     AND se.stat_type IN ('goal', 'ejection_shot_made', 'five_meter_taken_made', 'direct_shot_made')
    ), 0
  ) as team_score,
  -- Opponent score: CUMULATIVE count from all periods up to and including this one
  COALESCE(
    (SELECT COUNT(*) 
     FROM stat_events se 
     JOIN periods p2 ON p2.id = se.period_id
     WHERE p2.game_id = p.game_id 
     AND p2.period_number <= p.period_number
     AND se.stat_type IN ('goal_against', 'five_meter_goal_against', 'five_on_six_goal_against')
    ), 0
  ) as opponent_score
FROM periods p;