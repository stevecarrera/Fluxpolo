-- Allow public read access to teams table
-- This is needed so unauthenticated users can view team names when accessing invitation links
-- Team names are not sensitive information
CREATE POLICY "Public can view teams"
ON teams
FOR SELECT
TO public
USING (true);