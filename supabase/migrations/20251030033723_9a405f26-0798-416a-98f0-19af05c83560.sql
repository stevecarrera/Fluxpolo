-- Add status column to games table to track game completion
ALTER TABLE public.games 
ADD COLUMN status TEXT NOT NULL DEFAULT 'in_progress';

-- Add check constraint to ensure valid status values
ALTER TABLE public.games
ADD CONSTRAINT games_status_check 
CHECK (status IN ('in_progress', 'completed'));

-- Add index for filtering by status
CREATE INDEX idx_games_status ON public.games(status);

-- Add comment for documentation
COMMENT ON COLUMN public.games.status IS 'Game status: in_progress (default) or completed. Completed games are read-only.';