-- Drop the public viewing policy that exposes emails
DROP POLICY IF EXISTS "Public can view valid pending invitations" ON public.team_invitations;

-- The existing policies already cover the secure cases:
-- 1. "Team owners can view their invitations" - owners can see all invitations for their team
-- 2. "Users can view invitations sent to them" - authenticated users can see invitations matching their email
-- 3. "Invitees can update invitation status" - users can accept/decline their own invitations

-- No additional policy needed - all invitation access now requires authentication
-- This prevents enumeration attacks while maintaining functionality for authenticated users

-- Note: The invitation flow now requires users to sign in/sign up before viewing invitation details
-- This is more secure as it prevents email harvesting through invitation ID enumeration