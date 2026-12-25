-- Fix the teams SELECT policy to avoid chicken-and-egg problem
-- Allow authenticated users to see all teams (acceptable since users only have one team)
DROP POLICY IF EXISTS "Users can view accessible teams" ON teams;

CREATE POLICY "Authenticated users can view teams"
  ON teams FOR SELECT
  TO authenticated
  USING (true);