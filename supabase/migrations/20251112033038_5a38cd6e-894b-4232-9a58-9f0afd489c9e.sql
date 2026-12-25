-- Allow team owners to delete invitations for their team
CREATE POLICY "Team owners can delete invitations"
ON team_invitations
FOR DELETE
TO authenticated
USING (is_team_owner(auth.uid(), team_id));