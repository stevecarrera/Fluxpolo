-- Allow inserting the FIRST team member (owner) during team creation
-- This fixes the chicken-and-egg problem where the trigger can't add the owner
-- because no owner exists yet
CREATE POLICY "Allow initial owner insertion during team creation"
  ON public.team_members 
  FOR INSERT 
  WITH CHECK (
    (SELECT COUNT(*) FROM public.team_members WHERE team_id = team_members.team_id) = 0
  );