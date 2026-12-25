-- Step 1 of the database setup that is not covered by the migration files.
-- Run this in the Supabase SQL editor after the migrations, the drizzle file and
-- supabase/records/20261225_record_internal_endpoint_hardening.sql.
--
-- Replace YOUR_PROJECT_REF with your own Supabase project ref (the part before
-- .supabase.co in your project URL). Do not use anyone else's project.

-- 1a. Tell the database where this project's edge functions live.
--     The signup trigger and the weekly job build their URLs from this setting.
ALTER DATABASE postgres SET app.settings.supabase_url = 'https://YOUR_PROJECT_REF.supabase.co';

-- 1b. Create the two Vault secrets with NEW random values.
--     Generate each value yourself, for example with:  select encode(gen_random_bytes(32), 'hex');
--     Use a different value for each secret. Never reuse a value from another project.
--     If a secret with the same name already exists, this leaves it unchanged.
SELECT vault.create_secret('PASTE_NEW_RANDOM_VALUE_1', 'fluxpolo_welcome_email_secret', 'Sent by the signup trigger to send-welcome-email')
WHERE NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'fluxpolo_welcome_email_secret');

SELECT vault.create_secret('PASTE_NEW_RANDOM_VALUE_2', 'fluxpolo_seo_cron_secret', 'Sent by the weekly-seo-publish cron job to generate-and-publish-seo-post')
WHERE NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'fluxpolo_seo_cron_secret');
