-- Remove the old constraint that doesn't include 'regular_season'
ALTER TABLE games 
DROP CONSTRAINT IF EXISTS games_game_type_check;

-- Add updated constraint that includes 'regular_season'
ALTER TABLE games 
ADD CONSTRAINT games_game_type_check 
CHECK (game_type IN ('league', 'tournament', 'playoff', 'regular_season'));

-- Update the column comment
COMMENT ON COLUMN games.game_type IS 'Type of game: league, regular_season, tournament, or playoff';