CREATE OR REPLACE FUNCTION public.is_email_verified()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT email_confirmed_at IS NOT NULL FROM auth.users WHERE id = auth.uid()),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.is_email_verified() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_email_verified() TO authenticated;

DROP POLICY IF EXISTS "Users can view invitations sent to them" ON public.team_invitations;
CREATE POLICY "Users can view invitations sent to them"
ON public.team_invitations
FOR SELECT
TO authenticated
USING (lower(email) = lower(auth.email()) AND public.is_email_verified());

DROP POLICY IF EXISTS "Invitees can update invitation status" ON public.team_invitations;
CREATE POLICY "Invitees can update invitation status"
ON public.team_invitations
FOR UPDATE
TO authenticated
USING (lower(email) = lower(auth.email()) AND public.is_email_verified());

CREATE OR REPLACE FUNCTION public.accept_team_invitation(invitation_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  inv record;
  uid uuid := auth.uid();
  caller_email text;
  is_verified boolean;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT email, (email_confirmed_at IS NOT NULL)
    INTO caller_email, is_verified
  FROM auth.users WHERE id = uid;

  IF NOT is_verified THEN
    RAISE EXCEPTION 'Email not verified';
  END IF;

  SELECT * INTO inv FROM public.team_invitations WHERE id = invitation_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invitation not found'; END IF;
  IF inv.status <> 'pending' THEN RAISE EXCEPTION 'Invitation is not pending'; END IF;
  IF inv.expires_at IS NOT NULL AND inv.expires_at < now() THEN
    RAISE EXCEPTION 'Invitation expired';
  END IF;
  IF lower(inv.email) <> lower(caller_email) THEN
    RAISE EXCEPTION 'Invitation not addressed to this user';
  END IF;

  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = uid AND team_id = inv.team_id) THEN
    UPDATE public.team_invitations SET status = 'accepted' WHERE id = invitation_id;
    RETURN json_build_object('team_id', inv.team_id);
  END IF;

  INSERT INTO public.user_roles (user_id, team_id, role)
  VALUES (uid, inv.team_id, 'collaborator');

  UPDATE public.team_invitations
     SET status = 'accepted'
   WHERE id = invitation_id;

  RETURN json_build_object('team_id', inv.team_id);
END;
$function$;