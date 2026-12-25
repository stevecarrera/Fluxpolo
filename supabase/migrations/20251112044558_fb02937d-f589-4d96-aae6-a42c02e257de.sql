-- Drop the existing policy
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;

-- Create a more restrictive policy with explicit authentication check
CREATE POLICY "Authenticated users can view own profile" 
ON public.profiles
FOR SELECT 
TO authenticated
USING (auth.uid() = id);

-- Add policy to allow team members to view each other's profiles
-- This enables the team member list to show emails while preventing public enumeration
CREATE POLICY "Team members can view teammate profiles"
ON public.profiles
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM user_roles ur1
    INNER JOIN user_roles ur2 ON ur1.team_id = ur2.team_id
    WHERE ur1.user_id = auth.uid()
      AND ur2.user_id = profiles.id
  )
);

-- Note: These policies ensure:
-- 1. Only authenticated users can query profiles (prevents anonymous enumeration)
-- 2. Users can see their own profile
-- 3. Users can see profiles of teammates in shared teams
-- 4. No public access to email addresses