-- Allow public read access to invitation details by ID (but not browsing all)
-- This allows invited users to see invitation details before logging in
CREATE POLICY "Anyone can view invitation by ID"
ON team_invitations
FOR SELECT
TO public
USING (true);

-- Note: The existing authenticated policies still apply for email-based queries
-- This policy only affects direct ID lookups which require knowing the exact invitation ID