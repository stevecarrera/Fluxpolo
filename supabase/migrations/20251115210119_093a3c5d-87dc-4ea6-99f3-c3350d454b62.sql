-- Drop the old unique constraint
ALTER TABLE stat_events DROP CONSTRAINT IF EXISTS stat_events_unique_key;

-- Add new constraint with created_at for millisecond precision uniqueness
-- This allows multiple stats of the same type at the same game_clock_seconds
-- as long as they have different created_at timestamps (millisecond precision)
ALTER TABLE stat_events 
ADD CONSTRAINT stat_events_unique_key 
UNIQUE (game_id, player_id, period_id, stat_type, game_clock_seconds, created_at);