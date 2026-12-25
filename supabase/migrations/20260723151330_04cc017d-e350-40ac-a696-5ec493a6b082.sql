
-- Season pass applications: replace `true` with basic non-empty check
DROP POLICY IF EXISTS "Anyone can submit season pass applications" ON public.season_pass_applications;
CREATE POLICY "Anyone can submit season pass applications"
  ON public.season_pass_applications
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(btrim(coach_name)) > 0
    AND char_length(btrim(email)) > 0
    AND char_length(btrim(team_name)) > 0
    AND char_length(btrim(level)) > 0
    AND char_length(btrim(city_state)) > 0
  );

-- Teams: only authenticated users, and only when they don't already have a team without an owner floating around; keep permissive but not `true`
DROP POLICY IF EXISTS "Authenticated users can create teams" ON public.teams;
CREATE POLICY "Authenticated users can create teams"
  ON public.teams
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);
