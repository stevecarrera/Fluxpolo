-- Fix security definer view by converting to security invoker
ALTER VIEW vw_player_game_stats SET (security_invoker = true);