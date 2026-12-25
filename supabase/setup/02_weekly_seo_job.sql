-- Step 2. Create the weekly guide job on a new database.
-- Run this after supabase/setup/01_project_url_and_vault_secrets.sql.
-- Runs Mondays at 09:00 UTC and calls generate-and-publish-seo-post with the
-- cron secret stored in Vault. Safe to run again: it replaces a job with the same name.

SELECT cron.schedule(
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

-- The job only publishes when automatic publishing is turned on in the admin page
-- (seo_settings.auto_publish_enabled). A new database starts with it off.
