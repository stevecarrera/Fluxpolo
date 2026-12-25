-- Remove the accidental empty overtime period from the Russia game
DELETE FROM public.period_scores WHERE period_id = '20281874-65b1-4886-9d2a-4a80a5a70e55';
DELETE FROM public.periods
WHERE id = '20281874-65b1-4886-9d2a-4a80a5a70e55'
  AND NOT EXISTS (SELECT 1 FROM public.stat_events se WHERE se.period_id = '20281874-65b1-4886-9d2a-4a80a5a70e55');

-- Hide overtime periods that have no recorded events
CREATE OR REPLACE VIEW public.vw_period_scores_calculated AS
SELECT p.id AS period_id,
    p.game_id,
    p.period_number,
    COALESCE(( SELECT count(*)
           FROM stat_events se
             JOIN periods p2 ON p2.id = se.period_id
          WHERE p2.game_id = p.game_id AND p2.period_number <= p.period_number AND (se.stat_type = ANY (ARRAY['goal'::text, 'ejection_shot_made'::text, 'five_meter_taken_made'::text, 'direct_shot_made'::text]))), 0::bigint) AS team_score,
    COALESCE(( SELECT count(*)
           FROM stat_events se
             JOIN periods p2 ON p2.id = se.period_id
          WHERE p2.game_id = p.game_id AND p2.period_number <= p.period_number AND (se.stat_type = ANY (ARRAY['goal_against'::text, 'five_meter_goal_against'::text, 'five_on_six_goal_against'::text]))), 0::bigint) AS opponent_score
   FROM periods p
  WHERE p.period_number <= 4
     OR EXISTS (SELECT 1 FROM stat_events se WHERE se.period_id = p.id);

ALTER VIEW public.vw_period_scores_calculated SET (security_invoker = true);