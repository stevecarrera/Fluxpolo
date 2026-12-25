-- Create seo_topics table for SEO content pipeline
CREATE TABLE public.seo_topics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  topic TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  primary_keyword TEXT,
  intent TEXT CHECK (intent IN ('strategy', 'stats tracking', 'training', 'rules', 'analytics')),
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'in_progress', 'published', 'skipped')),
  last_error TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.seo_topics ENABLE ROW LEVEL SECURITY;

-- Admin-only access
CREATE POLICY "Admins can manage all topics" 
ON public.seo_topics 
FOR ALL 
USING (is_admin(auth.uid()));

-- Indexes for efficient querying
CREATE INDEX idx_seo_topics_status ON public.seo_topics(status);
CREATE INDEX idx_seo_topics_intent ON public.seo_topics(intent);

-- Seed with 25+ water polo topics
INSERT INTO public.seo_topics (topic, slug, primary_keyword, intent) VALUES
-- Stats tracking topics (highest priority)
('How to Track Water Polo Stats During a Game', 'how-to-track-water-polo-stats', 'water polo stats tracking', 'stats tracking'),
('What Stats Should a Water Polo Coach Track', 'what-stats-water-polo-coach-track', 'water polo coach stats', 'stats tracking'),
('Tracking Goalie Performance in Water Polo', 'tracking-goalie-performance-water-polo', 'water polo goalie stats', 'stats tracking'),
('How to Measure Shot Efficiency in Water Polo', 'measure-shot-efficiency-water-polo', 'water polo shot efficiency', 'stats tracking'),
('Tracking Exclusions and Man-Up Situations', 'tracking-exclusions-man-up-water-polo', 'water polo exclusions tracking', 'stats tracking'),
('How to Track Steals and Turnovers Effectively', 'track-steals-turnovers-water-polo', 'water polo turnovers', 'stats tracking'),
('Building a Water Polo Stat Sheet That Works', 'water-polo-stat-sheet-template', 'water polo stat sheet', 'stats tracking'),

-- Analytics topics
('Using Stats to Improve Your Water Polo Team', 'using-stats-improve-water-polo-team', 'water polo analytics', 'analytics'),
('How to Analyze Your Team 6-on-5 Conversion Rate', 'analyze-6-on-5-conversion-rate', 'water polo 6 on 5 stats', 'analytics'),
('Measuring Your Team 5-on-6 Kill Rate', 'measuring-5-on-6-kill-rate', 'water polo 5 on 6 defense', 'analytics'),
('Quarter-by-Quarter Analysis for Water Polo Coaches', 'quarter-by-quarter-water-polo-analysis', 'water polo game analysis', 'analytics'),
('How to Compare Player Performance Across Games', 'compare-player-performance-water-polo', 'water polo player comparison', 'analytics'),
('Season Stats That Actually Matter for Coaches', 'season-stats-that-matter-water-polo', 'water polo season stats', 'analytics'),

-- Strategy topics
('6-on-5 Offensive Strategies for High School Water Polo', '6-on-5-offensive-strategies-high-school', 'water polo 6 on 5 offense', 'strategy'),
('5-on-6 Defensive Strategies That Work', '5-on-6-defensive-strategies', 'water polo man down defense', 'strategy'),
('How to Run a Counterattack in Water Polo', 'how-to-run-counterattack-water-polo', 'water polo counterattack', 'strategy'),
('Coaching the Center Position in Water Polo', 'coaching-center-position-water-polo', 'water polo center strategy', 'strategy'),
('Zone Defense vs Man-to-Man in Water Polo', 'zone-vs-man-to-man-water-polo', 'water polo defense strategy', 'strategy'),
('How to Set Up Your Water Polo Offense', 'how-to-set-up-water-polo-offense', 'water polo offensive sets', 'strategy'),

-- Training topics
('Practice Drills for Better Shot Selection', 'practice-drills-shot-selection', 'water polo shooting drills', 'training'),
('How to Train Your Goalies for Game Day', 'train-goalies-game-day-water-polo', 'water polo goalie training', 'training'),
('Conditioning Drills for Water Polo Players', 'conditioning-drills-water-polo', 'water polo conditioning', 'training'),
('Teaching Young Players to Track the Ball', 'teaching-young-players-ball-tracking', 'water polo youth coaching', 'training'),

-- Rules topics
('Understanding Exclusion Rules in Water Polo', 'understanding-exclusion-rules-water-polo', 'water polo exclusion rules', 'rules'),
('What Coaches Need to Know About Water Polo Timeouts', 'water-polo-timeout-rules-coaches', 'water polo timeout rules', 'rules'),
('The Basics of Water Polo Possession Rules', 'water-polo-possession-rules-basics', 'water polo possession rules', 'rules');