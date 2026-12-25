-- Fix the security issue by setting the view to use SECURITY INVOKER
-- This ensures the view respects RLS policies of the querying user
ALTER VIEW vw_player_game_stats SET (security_invoker = on);