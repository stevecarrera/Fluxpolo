-- Add unique constraints to prevent duplicate stat events
ALTER TABLE stat_events 
ADD CONSTRAINT stat_events_unique_key 
UNIQUE (game_id, player_id, period_id, stat_type, game_clock_seconds);

-- Add unique constraints to prevent duplicate timeouts
ALTER TABLE timeouts 
ADD CONSTRAINT timeouts_unique_key 
UNIQUE (game_id, period_id, team_type, timeout_type, game_clock_seconds);