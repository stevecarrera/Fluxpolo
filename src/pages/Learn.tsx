import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useDocumentHead } from "@/hooks/useDocumentHead";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { GuidesIndex } from "@/components/site/GuidesIndex";
import { useSiteFonts } from "@/hooks/useSiteFonts";
import { getPrerenderedGuides } from "@/lib/prerenderedData";
import {
  GUIDES_DESCRIPTION,
  GUIDES_TITLE,
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  buildCollectionPageJsonLd,
  buildJsonLdGraph,
  guidesBreadcrumbItems,
} from "@/lib/seoSchema";

interface SeoPostListItem {
  slug: string;
  title: string;
  description: string | null;
}

const Learn = () => {
  const { data: posts, isLoading } = useQuery({
    queryKey: ['seo-posts-list'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('seo_posts')
        .select('slug, title, description')
        .eq('status', 'published')
        .order('published_at', { ascending: false });
      
      if (error) throw error;
      return data as SeoPostListItem[];
    },
    staleTime: 1000 * 60 * 30, // 30 minutes
    // A prerendered page already shows the list; start from it and refresh in the background.
    initialData: getPrerenderedGuides,
    initialDataUpdatedAt: 0,
  });

  useSiteFonts();

  useDocumentHead({
    title: `${GUIDES_TITLE} | FluxPolo`,
    description: GUIDES_DESCRIPTION,
    canonicalUrl: buildCanonicalUrl("/learn"),
    robots: "index, follow",
    jsonLd: buildJsonLdGraph([
      buildCollectionPageJsonLd({
        name: GUIDES_TITLE,
        description: GUIDES_DESCRIPTION,
        path: "/learn",
        posts: posts ?? [],
      }),
      buildBreadcrumbJsonLd(guidesBreadcrumbItems()),
    ]),
  });

  return (
    <div className="fp-site">
      <SiteHeader />
      <GuidesIndex posts={posts ?? []} isLoading={isLoading} />
      <SiteFooter showContact />
    </div>
  );
};

export default Learn;
