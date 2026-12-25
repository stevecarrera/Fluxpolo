-- Phase 4: Secure Views - Make them respect RLS

-- Set security_invoker = true on all views to make them respect underlying table RLS
-- This fixes the SECURITY DEFINER view warnings

ALTER VIEW vw_period_scores_calculated SET (security_invoker = true);
ALTER VIEW vw_player_game_stats SET (security_invoker = true);
ALTER VIEW vw_player_season_totals SET (security_invoker = true);