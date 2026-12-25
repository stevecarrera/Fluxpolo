-- Add priority column to seo_topics (lower = higher priority)
ALTER TABLE public.seo_topics 
ADD COLUMN priority INTEGER NOT NULL DEFAULT 10;

-- Add index for priority-based ordering
CREATE INDEX idx_seo_topics_priority ON public.seo_topics(priority, created_at);

-- Add new intent values for general topics
ALTER TABLE public.seo_topics 
DROP CONSTRAINT IF EXISTS seo_topics_intent_check;

ALTER TABLE public.seo_topics 
ADD CONSTRAINT seo_topics_intent_check 
CHECK (intent IN ('strategy', 'stats tracking', 'training', 'rules', 'analytics', 'positions', 'pathways', 'coaching'));