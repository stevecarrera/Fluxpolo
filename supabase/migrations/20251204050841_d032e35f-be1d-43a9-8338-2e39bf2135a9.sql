-- Add inviter_email and team_name columns to team_invitations
ALTER TABLE team_invitations 
ADD COLUMN inviter_email text,
ADD COLUMN team_name text;

-- Add policy to allow anyone to view pending invitations by ID (for pre-auth display)
CREATE POLICY "Anyone can view pending invitation by ID"
ON team_invitations FOR SELECT
USING (status = 'pending');