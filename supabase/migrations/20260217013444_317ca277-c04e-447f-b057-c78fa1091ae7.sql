
-- Create a secure function to preview invitations without exposing emails
CREATE OR REPLACE FUNCTION public.get_invitation_preview(invitation_id uuid)
RETURNS TABLE(team_name text, inviter_first_name text, status text, expires_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT 
    ti.team_name,
    split_part(ti.inviter_email, '@', 1) as inviter_first_name,
    ti.status,
    ti.expires_at
  FROM team_invitations ti
  WHERE ti.id = invitation_id 
    AND ti.status = 'pending' 
    AND ti.expires_at > now();
$$;

-- Drop the overly permissive public SELECT policy
DROP POLICY IF EXISTS "Anyone can view pending invitation by ID" ON public.team_invitations;
