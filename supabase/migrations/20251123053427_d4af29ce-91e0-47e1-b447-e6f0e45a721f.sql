-- Create season_pass_applications table
CREATE TABLE public.season_pass_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coach_name text NOT NULL,
  email text NOT NULL,
  team_name text NOT NULL,
  level text NOT NULL,
  city_state text NOT NULL,
  why_fluxpolo text,
  phone_number text,
  created_at timestamptz DEFAULT now(),
  status text DEFAULT 'pending' NOT NULL,
  CONSTRAINT valid_level CHECK (level IN ('HS Girls', 'HS Boys', 'Club', 'College')),
  CONSTRAINT valid_status CHECK (status IN ('pending', 'approved', 'rejected'))
);

-- Create indexes for performance
CREATE INDEX idx_season_pass_applications_email ON public.season_pass_applications(email);
CREATE INDEX idx_season_pass_applications_created_at ON public.season_pass_applications(created_at DESC);

-- Enable Row Level Security
ALTER TABLE public.season_pass_applications ENABLE ROW LEVEL SECURITY;

-- Allow anonymous users to insert applications
CREATE POLICY "Anyone can submit season pass applications"
  ON public.season_pass_applications
  FOR INSERT
  TO anon
  WITH CHECK (true);

-- No public read access (only for admins via direct database access)
-- No SELECT, UPDATE, or DELETE policies for public users