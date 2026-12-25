
-- 1) user_roles: remove permissive self-insert; only SECURITY DEFINER RPCs may insert
DROP POLICY IF EXISTS "Users can insert own roles" ON public.user_roles;

-- Accept team invitation (replaces client-side insert)
CREATE OR REPLACE FUNCTION public.accept_team_invitation(invitation_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = uid) THEN
    RAISE EXCEPTION 'User already has a team';
  END IF;

  INSERT INTO public.user_roles (user_id, team_id, role)
  VALUES (uid, inv.team_id, 'collaborator');

  UPDATE public.team_invitations
     SET status = 'accepted'
   WHERE id = invitation_id;

  RETURN json_build_object('team_id', inv.team_id);
END;
$$;

REVOKE ALL ON FUNCTION public.accept_team_invitation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_team_invitation(uuid) TO authenticated;

-- Claim an orphan team (replaces client-side owner insert in migrateExistingTeam)
CREATE OR REPLACE FUNCTION public.claim_orphan_team(team_id_input uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE team_id = team_id_input) THEN
    RAISE EXCEPTION 'Team already has members';
  END IF;
  INSERT INTO public.user_roles (user_id, team_id, role)
  VALUES (uid, team_id_input, 'owner');
  RETURN team_id_input;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_orphan_team(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_orphan_team(uuid) TO authenticated;

-- 2) team_invitations: require verified email
DROP POLICY IF EXISTS "Users can view invitations sent to them" ON public.team_invitations;
CREATE POLICY "Users can view invitations sent to them"
  ON public.team_invitations
  FOR SELECT
  TO authenticated
  USING (
    email = auth.email()
    AND COALESCE((auth.jwt() ->> 'email_verified')::boolean, false) = true
  );

DROP POLICY IF EXISTS "Invitees can update invitation status" ON public.team_invitations;
CREATE POLICY "Invitees can update invitation status"
  ON public.team_invitations
  FOR UPDATE
  TO authenticated
  USING (
    email = auth.email()
    AND COALESCE((auth.jwt() ->> 'email_verified')::boolean, false) = true
  );

-- 3) pdf_links: drop public SELECT, provide RPC that only returns URL for one code
DROP POLICY IF EXISTS "Anyone can read pdf_links by short_code" ON public.pdf_links;

CREATE OR REPLACE FUNCTION public.resolve_pdf_link(_short_code text)
RETURNS TABLE(signed_url text, expires_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT signed_url, expires_at
  FROM public.pdf_links
  WHERE short_code = _short_code
    AND expires_at > now()
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.resolve_pdf_link(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_pdf_link(text) TO anon, authenticated;

-- 4) create_team_with_owner: add input validation and force owner_id = auth.uid()
CREATE OR REPLACE FUNCTION public.create_team_with_owner(
  team_name text,
  team_level text,
  team_season text,
  owner_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_team_id uuid;
  result json;
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF owner_id <> uid THEN RAISE EXCEPTION 'Owner must be the calling user'; END IF;

  IF team_name IS NULL OR length(btrim(team_name)) < 1 OR length(team_name) > 100 THEN
    RAISE EXCEPTION 'Team name must be 1-100 characters';
  END IF;
  IF team_level IS NULL OR length(btrim(team_level)) < 1 OR length(team_level) > 50 THEN
    RAISE EXCEPTION 'Team level must be 1-50 characters';
  END IF;
  IF team_season IS NULL OR length(btrim(team_season)) < 1 OR length(team_season) > 30 THEN
    RAISE EXCEPTION 'Team season must be 1-30 characters';
  END IF;

  INSERT INTO public.teams (name, level, season)
  VALUES (btrim(team_name), btrim(team_level), btrim(team_season))
  RETURNING id INTO new_team_id;

  INSERT INTO public.user_roles (user_id, team_id, role)
  VALUES (uid, new_team_id, 'owner');

  SELECT json_build_object(
    'id', id,
    'name', name,
    'level', level,
    'season', season,
    'created_at', created_at
  ) INTO result
  FROM public.teams
  WHERE id = new_team_id;

  RETURN result;
END;
$$;

-- 5) season_pass_applications: length validation + prevent duplicate pending submissions
CREATE OR REPLACE FUNCTION public.validate_season_pass_application()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.coach_name IS NULL OR length(btrim(NEW.coach_name)) < 1 OR length(NEW.coach_name) > 100 THEN
    RAISE EXCEPTION 'Invalid coach name';
  END IF;
  IF NEW.email IS NULL OR length(NEW.email) > 254
     OR NEW.email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Invalid email';
  END IF;
  IF NEW.team_name IS NULL OR length(NEW.team_name) > 100 THEN
    RAISE EXCEPTION 'Invalid team name';
  END IF;
  IF NEW.level IS NULL OR length(NEW.level) > 50 THEN
    RAISE EXCEPTION 'Invalid level';
  END IF;
  IF NEW.city_state IS NULL OR length(NEW.city_state) > 100 THEN
    RAISE EXCEPTION 'Invalid city/state';
  END IF;
  IF NEW.why_fluxpolo IS NOT NULL AND length(NEW.why_fluxpolo) > 2000 THEN
    RAISE EXCEPTION 'Why FluxPolo field too long';
  END IF;
  IF NEW.phone_number IS NOT NULL AND length(NEW.phone_number) > 30 THEN
    RAISE EXCEPTION 'Invalid phone number';
  END IF;
  NEW.email := lower(btrim(NEW.email));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_season_pass_application ON public.season_pass_applications;
CREATE TRIGGER trg_validate_season_pass_application
BEFORE INSERT ON public.season_pass_applications
FOR EACH ROW EXECUTE FUNCTION public.validate_season_pass_application();

-- Prevent duplicate pending submissions from same email
CREATE UNIQUE INDEX IF NOT EXISTS idx_season_pass_applications_pending_email
  ON public.season_pass_applications ((lower(email)))
  WHERE status = 'pending';

-- 6) SEO generation rate limiting
CREATE TABLE IF NOT EXISTS public.seo_generation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  triggered_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.seo_generation_events TO service_role;
ALTER TABLE public.seo_generation_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can view seo generation events"
  ON public.seo_generation_events
  FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

-- 7) Views: enforce security_invoker
ALTER VIEW public.vw_player_game_stats SET (security_invoker = true);
ALTER VIEW public.vw_player_season_totals SET (security_invoker = true);

-- 8) Tighten EXECUTE on SECURITY DEFINER functions
REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.is_team_owner(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_team_owner(uuid, uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.has_team_access(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_team_access(uuid, uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.create_team_with_owner(text, text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_team_with_owner(text, text, text, uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.sync_all_completed_games_missing_scores() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.sync_period_scores_for_game(uuid) FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- get_invitation_preview is intentionally callable pre-login for invite preview; keep anon
REVOKE EXECUTE ON FUNCTION public.get_invitation_preview(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_invitation_preview(uuid) TO anon, authenticated;
