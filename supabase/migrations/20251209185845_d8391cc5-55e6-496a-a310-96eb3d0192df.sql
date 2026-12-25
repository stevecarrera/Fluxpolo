-- Create table for short PDF links
CREATE TABLE public.pdf_links (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  short_code text UNIQUE NOT NULL,
  signed_url text NOT NULL,
  game_id uuid REFERENCES public.games(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  expires_at timestamptz NOT NULL
);

-- Enable RLS
ALTER TABLE public.pdf_links ENABLE ROW LEVEL SECURITY;

-- Allow public read access for redirect lookups (anyone with the short code can access)
CREATE POLICY "Anyone can read pdf_links by short_code"
ON public.pdf_links
FOR SELECT
USING (true);

-- Allow authenticated users to insert pdf_links for games they have access to
CREATE POLICY "Users can insert pdf_links for accessible teams"
ON public.pdf_links
FOR INSERT
WITH CHECK (EXISTS (
  SELECT 1 FROM games 
  WHERE games.id = pdf_links.game_id 
  AND has_team_access(auth.uid(), games.team_id)
));

-- Create index for fast short_code lookups
CREATE INDEX idx_pdf_links_short_code ON public.pdf_links(short_code);