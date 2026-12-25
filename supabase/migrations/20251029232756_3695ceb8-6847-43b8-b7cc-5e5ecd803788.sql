-- Create opponents table
CREATE TABLE public.opponents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on opponents
ALTER TABLE public.opponents ENABLE ROW LEVEL SECURITY;

-- Allow all operations on opponents (matches existing pattern)
CREATE POLICY "Allow all operations on opponents"
ON public.opponents
FOR ALL
USING (true)
WITH CHECK (true);

-- Create period_scores table
CREATE TABLE public.period_scores (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  period_id UUID NOT NULL REFERENCES public.periods(id) ON DELETE CASCADE,
  team_score INTEGER NOT NULL DEFAULT 0,
  opponent_score INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(period_id)
);

-- Enable RLS on period_scores
ALTER TABLE public.period_scores ENABLE ROW LEVEL SECURITY;

-- Allow all operations on period_scores
CREATE POLICY "Allow all operations on period_scores"
ON public.period_scores
FOR ALL
USING (true)
WITH CHECK (true);

-- Create index for faster lookups
CREATE INDEX idx_period_scores_game_id ON public.period_scores(game_id);
CREATE INDEX idx_period_scores_period_id ON public.period_scores(period_id);