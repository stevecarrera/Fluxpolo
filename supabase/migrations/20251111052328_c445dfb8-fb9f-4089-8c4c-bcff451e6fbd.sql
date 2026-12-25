-- Drop the existing policy that checks for coach role
DROP POLICY IF EXISTS "Users with coach role can create teams" ON public.teams;

-- Create temporary diagnostic policy that only checks authentication
CREATE POLICY "Authenticated users can create teams (temp diagnostic)"
  ON public.teams
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);