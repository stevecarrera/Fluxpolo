-- Create table for temporary cap overrides during games
CREATE TABLE public.game_cap_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  original_jersey_number text NOT NULL,
  temporary_jersey_number text NOT NULL,
  created_at timestamptz DEFAULT now(),
  UNIQUE(game_id, player_id)
);

-- Enable Row Level Security
ALTER TABLE public.game_cap_overrides ENABLE ROW LEVEL SECURITY;

-- RLS policies (same pattern as other game-related tables)
CREATE POLICY "Users can view cap overrides from accessible teams"
  ON public.game_cap_overrides FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM games WHERE games.id = game_cap_overrides.game_id 
    AND has_team_access(auth.uid(), games.team_id)
  ));

CREATE POLICY "Users can insert cap overrides to accessible teams"
  ON public.game_cap_overrides FOR INSERT
  WITH CHECK (EXISTS (
    SELECT 1 FROM games WHERE games.id = game_cap_overrides.game_id 
    AND has_team_access(auth.uid(), games.team_id)
  ));

CREATE POLICY "Users can update cap overrides from accessible teams"
  ON public.game_cap_overrides FOR UPDATE
  USING (EXISTS (
    SELECT 1 FROM games WHERE games.id = game_cap_overrides.game_id 
    AND has_team_access(auth.uid(), games.team_id)
  ));

CREATE POLICY "Users can delete cap overrides from accessible teams"
  ON public.game_cap_overrides FOR DELETE
  USING (EXISTS (
    SELECT 1 FROM games WHERE games.id = game_cap_overrides.game_id 
    AND has_team_access(auth.uid(), games.team_id)
  ));