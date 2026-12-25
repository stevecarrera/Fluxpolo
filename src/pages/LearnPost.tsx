import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useDocumentHead } from "@/hooks/useDocumentHead";
import { getPrerenderedArticle } from "@/lib/prerenderedData";
import {
  articleBreadcrumbItems,
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  buildJsonLdGraph,
  resolveDescription,
} from "@/lib/seoSchema";
import { 
  ArticleLayout, 
  ArticleContent, 
  ArticleSkeleton, 
  ArticleNotFound 
} from "@/components/ArticleLayout";

interface SeoPost {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  content_html: string;
  published_at: string | null;
}

const LearnPost = () => {
  const { slug } = useParams<{ slug: string }>();

  const { data: post, isLoading } = useQuery({
    queryKey: ['seo-post', slug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('seo_posts')
        .select('id, slug, title, description, content_html, published_at')
        .eq('slug', slug)
        .eq('status', 'published')
        .maybeSingle();
      
      if (error) throw error;
      return data as SeoPost | null;
    },
    enabled: !!slug,
    staleTime: 1000 * 60 * 30,
    // A prerendered page already shows the guide; start from it and refresh in the background.
    initialData: () => getPrerenderedArticle(slug),
    initialDataUpdatedAt: 0,
  });

  const description = post ? resolveDescription(post.description, post.content_html) : undefined;

  useDocumentHead({
    title: post ? `${post.title} | FluxPolo` : 'Loading... | FluxPolo',
    description: description || undefined,
    canonicalUrl: post ? buildCanonicalUrl(`/learn/${post.slug}`) : undefined,
    robots: post ? 'index, follow' : 'noindex, nofollow',
    ogType: post ? 'article' : 'website',
    jsonLd: post
      ? buildJsonLdGraph([
          buildArticleJsonLd({
            title: post.title,
            description: post.description,
            slug: post.slug,
            publishedAt: post.published_at,
            contentHtml: post.content_html,
          }),
          buildBreadcrumbJsonLd(articleBreadcrumbItems(post.title, post.slug)),
        ])
      : undefined,
  });

  if (!isLoading && !post) {
    return (
      <ArticleLayout showCta={false}>
        <ArticleNotFound />
      </ArticleLayout>
    );
  }

  return (
    <ArticleLayout>
      {isLoading ? (
        <ArticleSkeleton />
      ) : post ? (
        <ArticleContent 
          title={post.title}
          publishedAt={post.published_at}
          contentHtml={post.content_html}
        />
      ) : null}
    </ArticleLayout>
  );
};

export default LearnPost;
