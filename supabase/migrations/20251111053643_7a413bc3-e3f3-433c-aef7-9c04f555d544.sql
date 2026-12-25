-- Drop the buggy policy that has incorrect table reference
DROP POLICY IF EXISTS "Allow initial owner insertion during team creation" ON public.team_members;

-- Create the corrected policy with proper table alias
CREATE POLICY "Allow initial owner insertion during team creation"
  ON public.team_members
  FOR INSERT
  TO authenticated
  WITH CHECK (
    -- Check if this is the first member for this specific team
    -- Using alias 'existing_members' to properly reference existing rows
    NOT EXISTS (
      SELECT 1 
      FROM team_members existing_members
      WHERE existing_members.team_id = team_members.team_id
    )
  );

-- Clean up orphaned teams (teams with no members from failed transactions)
DELETE FROM public.teams
WHERE id NOT IN (SELECT DISTINCT team_id FROM public.team_members);