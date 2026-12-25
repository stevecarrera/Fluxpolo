-- Create timeouts table for tracking team and opponent timeouts
CREATE TABLE public.timeouts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  period_id UUID NOT NULL REFERENCES public.periods(id) ON DELETE CASCADE,
  team_type TEXT NOT NULL CHECK (team_type IN ('team', 'opponent')),
  timeout_type TEXT NOT NULL CHECK (timeout_type IN ('full', 'thirty_second')),
  game_clock_seconds INTEGER NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Add indexes for efficient queries
CREATE INDEX idx_timeouts_game ON public.timeouts(game_id);
CREATE INDEX idx_timeouts_period ON public.timeouts(period_id);

-- Enable Row Level Security
ALTER TABLE public.timeouts ENABLE ROW LEVEL SECURITY;

-- Create RLS policy
CREATE POLICY "Allow all operations" 
ON public.timeouts 
FOR ALL 
USING (true) 
WITH CHECK (true);