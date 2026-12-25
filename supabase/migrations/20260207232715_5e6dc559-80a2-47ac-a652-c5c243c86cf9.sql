
-- Add games limit column (NULL = unlimited for beta users)
ALTER TABLE profiles ADD COLUMN trial_games_limit integer DEFAULT NULL;

-- Remove the time-based trial column
ALTER TABLE profiles DROP COLUMN trial_ends_at;

-- Update trigger: new signups get 10 free games instead of time-based trial
CREATE OR REPLACE FUNCTION public.handle_new_user()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $$
BEGIN
  INSERT INTO profiles (id, trial_games_limit)
  VALUES (new.id, 10);

  -- Call welcome email edge function via pg_net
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
