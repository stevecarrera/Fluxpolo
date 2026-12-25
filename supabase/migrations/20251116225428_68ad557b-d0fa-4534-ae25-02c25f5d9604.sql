-- Phase 3: Secure Teams Table - Remove Public Access

-- Remove the public access policy
DROP POLICY IF EXISTS "Public can view teams" ON teams;

-- Remove the overly permissive authenticated users policy
DROP POLICY IF EXISTS "Authenticated users can view teams" ON teams;

-- Add team-scoped policy for SELECT - users can only see teams they have access to
CREATE POLICY "Users can view accessible teams"
ON teams FOR SELECT
USING (has_team_access(auth.uid(), id));

-- Keep the create policy - users need to create their first team
-- "Authenticated users can create teams" - already exists and is correct

-- Other policies already use is_team_owner and are correct:
-- "Team owners can update teams"
-- "Team owners can delete teams"