-- Create seo_posts table for SEO content system
CREATE TABLE public.seo_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  content_html TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.seo_posts ENABLE ROW LEVEL SECURITY;

-- Public read access for published posts only
CREATE POLICY "Anyone can view published posts" 
ON public.seo_posts 
FOR SELECT 
USING (status = 'published');

-- Admin full access for managing posts
CREATE POLICY "Admins can manage all posts" 
ON public.seo_posts 
FOR ALL 
USING (is_admin(auth.uid()));

-- Create index for slug lookups (most common query)
CREATE INDEX idx_seo_posts_slug ON public.seo_posts(slug);

-- Create index for listing published posts
CREATE INDEX idx_seo_posts_status_published_at ON public.seo_posts(status, published_at DESC);