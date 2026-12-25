-- Drop the overly permissive policy that allows anyone to view any invitation
DROP POLICY IF EXISTS "Anyone can view invitation by ID" ON public.team_invitations;

-- Add a more restrictive policy that only allows viewing pending, non-expired invitations
-- This maintains the invitation flow while preventing enumeration of old/expired invitations
CREATE POLICY "Public can view valid pending invitations" 
ON public.team_invitations
FOR SELECT 
USING (
  status = 'pending' 
  AND expires_at > now()
);

-- The existing policies already cover:
-- 1. Team owners can view their invitations
-- 2. Authenticated users can view invitations sent to their email
-- This new policy only allows unauthenticated users to see pending, non-expired invitations