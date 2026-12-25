-- Fix security definer issue by making view security invoker
-- This ensures RLS policies are enforced based on the querying user, not the view creator
DROP VIEW IF EXISTS vw_period_scores_calculated;

CREATE OR REPLACE VIEW vw_period_scores_calculated 
WITH (security_invoker = true) AS
SELECT 
  p.id as period_id,
  p.game_id,
  p.period_number,
  -- Team score: count team goals
  COALESCE(
    (SELECT COUNT(*) 
     FROM stat_events se 
     WHERE se.period_id = p.id 
     AND se.stat_type IN ('goal', 'ejection_shot_made', 'five_meter_taken_made')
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