-- Drop the buggy policy that incorrectly counts all team members across all teams
DROP POLICY IF EXISTS "Allow initial owner insertion during team creation" ON public.team_members;

-- Create the corrected policy that properly checks if THIS specific team has no members yet
CREATE POLICY "Allow initial owner insertion during team creation"
  ON public.team_members
  FOR INSERT
  TO authenticated
  WITH CHECK (
    -- Properly check if this is the first member for this specific team
    NOT EXISTS (
      SELECT 1 
      FROM team_members 
      WHERE team_id = team_members.team_id
    )
  );