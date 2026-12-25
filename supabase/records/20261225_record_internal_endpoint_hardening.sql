-- Security hardening for the database. Run this after the files in supabase/migrations
-- and drizzle/migrations/0000_tighten_team_and_pdf_storage_rules.sql.
-- Originally a record of changes applied directly to the live database.
-- It documents security hardening that was applied directly to the live database,
-- copied from the live definitions on 2026-12-25.
-- Idempotent: every statement is safe to run where the change already exists.
--
-- Not created here (they hold secret values and already exist in Vault):
--   vault secret 'fluxpolo_seo_cron_secret'       -> sent by the weekly-seo-publish cron job as x-cron-secret
--   vault secret 'fluxpolo_welcome_email_secret'  -> sent by public.handle_new_user() as x-internal-secret

-- 1. Internal secret check, callable by service_role only.
CREATE OR REPLACE FUNCTION public.verify_internal_secret(secret_name text, presented text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'vault', 'pg_temp'
AS $function$
  select presented is not null
     and length(presented) >= 32
     and exists (
       select 1 from vault.decrypted_secrets s
       where s.name = secret_name
         and s.decrypted_secret = presented
     );
$function$;

REVOKE ALL ON FUNCTION public.verify_internal_secret(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_internal_secret(text, text) TO service_role;

-- 2. Password reset rate-limit log. RLS on, no policies: only service_role reaches it.
CREATE TABLE IF NOT EXISTS public.password_reset_attempts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email_hash text NOT NULL,
  ip_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS password_reset_attempts_email_idx
  ON public.password_reset_attempts USING btree (email_hash, created_at);
CREATE INDEX IF NOT EXISTS password_reset_attempts_ip_idx
  ON public.password_reset_attempts USING btree (ip_hash, created_at);

REVOKE ALL ON public.password_reset_attempts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.password_reset_attempts TO service_role;
ALTER TABLE public.password_reset_attempts ENABLE ROW LEVEL SECURITY;

-- 3. Signup trigger: welcome email request carries the internal secret and can never fail signup.
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into profiles (id, trial_games_limit)
  values (new.id, 10);

  -- Call welcome email edge function via pg_net. Never let email problems fail signup.
  begin
    perform net.http_post(
      url := coalesce(nullif(current_setting('app.settings.supabase_url', true), ''), (select decrypted_secret from vault.decrypted_secrets where name = 'fluxpolo_supabase_url')) || '/functions/v1/send-welcome-email',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-internal-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'fluxpolo_welcome_email_secret')
      ),
      body := jsonb_build_object(
        'email', new.email,
        'user_id', new.id
      )
    );
  exception when others then
    raise warning 'welcome email request failed';
  end;

  return new;
end;
$function$;

-- 4. Only admins may claim a team that has no members.
CREATE OR REPLACE FUNCTION public.claim_orphan_team(team_id_input uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.is_admin(uid) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE team_id = team_id_input) THEN
    RAISE EXCEPTION 'Team already has members';
  END IF;
  INSERT INTO public.user_roles (user_id, team_id, role)
  VALUES (uid, team_id_input, 'owner');
  RETURN team_id_input;
END;
$function$;

-- 5. Weekly SEO cron job sends x-cron-secret from Vault.
--    Only touches a job that exists and does not send the header yet.
DO $do$
BEGIN
  IF to_regclass('cron.job') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM cron.job
      WHERE jobname = 'weekly-seo-publish'
        AND command NOT LIKE '%x-cron-secret%'
    ) THEN
      PERFORM cron.schedule(
        'weekly-seo-publish',
        '0 9 * * 1',
        $cmd$
  SELECT net.http_post(
    url := coalesce(nullif(current_setting('app.settings.supabase_url', true), ''), (select decrypted_secret from vault.decrypted_secrets where name = 'fluxpolo_supabase_url')) || '/functions/v1/generate-and-publish-seo-post',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'fluxpolo_seo_cron_secret')
    ),
    body := '{"mode": "scheduled"}'::jsonb,
    timeout_milliseconds := 120000
  ) AS request_id;
  $cmd$
      );
    END IF;
  END IF;
END
$do$;
