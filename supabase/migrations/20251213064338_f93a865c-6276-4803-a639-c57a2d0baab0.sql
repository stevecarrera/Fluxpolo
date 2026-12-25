-- Create seo_settings table for automation control
CREATE TABLE IF NOT EXISTS public.seo_settings (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  auto_publish_enabled boolean NOT NULL DEFAULT false,
  cadence text NOT NULL DEFAULT 'weekly',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.seo_settings ENABLE ROW LEVEL SECURITY;

-- Only admins can view and manage settings
CREATE POLICY "Admins can manage seo_settings"
  ON public.seo_settings
  FOR ALL
  USING (is_admin(auth.uid()));

-- Insert default row if not exists
INSERT INTO public.seo_settings (id, auto_publish_enabled, cadence)
VALUES ('00000000-0000-0000-0000-000000000001', false, 'weekly')
ON CONFLICT (id) DO NOTHING;

-- Enable pg_cron and pg_net extensions if not already enabled
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;