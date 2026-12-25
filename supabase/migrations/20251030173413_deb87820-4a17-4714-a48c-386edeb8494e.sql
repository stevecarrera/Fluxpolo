-- Add game_type column to games table
ALTER TABLE games 
ADD COLUMN game_type TEXT NOT NULL DEFAULT 'league'
CHECK (game_type IN ('league', 'tournament', 'playoff'));

-- Add index for better filtering performance
CREATE INDEX idx_games_game_type ON games(game_type);

-- Add comment for documentation
COMMENT ON COLUMN games.game_type IS 'Type of game: league (regular season), tournament, or playoff';