import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useDocumentHead } from "@/hooks/useDocumentHead";
import { useAuth } from "@/hooks/useAuth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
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
  status: string;
  published_at: string | null;
}

const AdminSeoPreview = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const [isAdmin, setIsAdmin] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(true);

  useEffect(() => {
    const checkAdminStatus = async () => {
      if (!user) {
        setCheckingAdmin(false);
        return;
      }

      const { data } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .maybeSingle();

      setIsAdmin(!!data);
      setCheckingAdmin(false);
    };

    if (user) {
      checkAdminStatus();
    } else if (!authLoading) {
      setCheckingAdmin(false);
    }
  }, [user, authLoading]);

  const { data: post, isLoading } = useQuery({
    queryKey: ['admin-seo-preview', slug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('seo_posts')
        .select('id, slug, title, description, content_html, status, published_at')
        .eq('slug', slug)
        .maybeSingle();
      
      if (error) throw error;
      return data as SeoPost | null;
    },
    enabled: !!slug && isAdmin,
    staleTime: 1000 * 60 * 5,
  });

  useDocumentHead({
    title: post ? `Preview: ${post.title} | FluxPolo Admin` : 'Preview | FluxPolo Admin',
    robots: 'noindex, nofollow'
  });

  if (authLoading || checkingAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center">
        <p className="text-muted-foreground mb-4">Access denied. Admin only.</p>
        <Button onClick={() => navigate("/app")}>Go to Dashboard</Button>
      </div>
    );
  }

  const backLink = { to: "/app/admin", label: "← Back to Admin" };

  const previewBanner = (
    <div className="bg-yellow-500/20 border-b border-yellow-500/30 px-4 py-2">
      <div className="container mx-auto flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Badge variant="outline" className="bg-yellow-500/20 text-yellow-600 border-yellow-500/30">
            Draft Preview
          </Badge>
          <span className="text-sm text-yellow-600">This post is not yet published</span>
        </div>
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={() => navigate("/app/admin")}
          className="gap-2"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Admin
        </Button>
      </div>
    </div>
  );

  if (!isLoading && !post) {
    return (
      <ArticleLayout backLink={backLink} previewBanner={previewBanner}>
        <ArticleNotFound backLink={backLink} />
      </ArticleLayout>
    );
  }

  return (
    <ArticleLayout backLink={backLink} previewBanner={previewBanner}>
      {isLoading ? (
        <ArticleSkeleton />
      ) : post ? (
        <ArticleContent 
          title={post.title}
          publishedAt={post.published_at}
          contentHtml={post.content_html}
          showUnpublished
        />
      ) : null}
    </ArticleLayout>
  );
};

export default AdminSeoPreview;
