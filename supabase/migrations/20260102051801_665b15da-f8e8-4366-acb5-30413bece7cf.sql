-- Add retry_count column to track failed generation attempts
ALTER TABLE public.seo_topics ADD COLUMN retry_count integer NOT NULL DEFAULT 0;