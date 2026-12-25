-- Add unique constraint to prevent duplicate timeouts
-- A timeout is considered unique by its game, period, team, type, and time
ALTER TABLE timeouts 
ADD CONSTRAINT unique_timeout 
UNIQUE (game_id, period_id, team_type, timeout_type, game_clock_seconds);