
-- Add trial_ends_at column to profiles (NULL = unlimited access for existing beta users)
ALTER TABLE profiles
  ADD COLUMN trial_ends_at timestamptz DEFAULT NULL;

-- Update the handle_new_user trigger to set 30-day trial for new signups
CREATE OR REPLACE FUNCTION public.handle_new_user()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $$
DECLARE
  edge_function_url text;
BEGIN
  INSERT INTO profiles (id, trial_ends_at)
  VALUES (new.id, now() + interval '30 days');

  -- Call welcome email edge function via pg_net
  SELECT INTO edge_function_url
    current_setting('app.settings.supabase_url', true) || '/functions/v1/send-welcome-email';

  PERFORM net.http_post(
    url := current_setting('app.settings.supabase_url', true) || '/functions/v1/send-welcome-email',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.settings.service_role_key', true)
    ),
    body := jsonb_build_object(
      'email', new.email,
      'user_id', new.id
    )
  );

  RETURN new;
END;
$$;
