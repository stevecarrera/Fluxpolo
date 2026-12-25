import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, RefreshCw, Sparkles, ExternalLink, Loader2, Eye, Send, Zap, Pencil } from "lucide-react";
import { EditSeoPostDialog } from "@/components/EditSeoPostDialog";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { format } from "date-fns";

type ApplicationStatus = "pending" | "contacted" | "approved" | "rejected";

interface Application {
  id: string;
  coach_name: string;
  email: string;
  team_name: string;
  level: string;
  city_state: string;
  why_fluxpolo: string | null;
  phone_number: string | null;
  status: string;
  created_at: string;
}

interface SeoPost {
  id: string;
  slug: string;
  title: string;
  description?: string | null;
  content_html?: string;
  status: string;
  published_at: string | null;
  created_at: string;
}

interface SeoSettings {
  id: string;
  auto_publish_enabled: boolean;
  cadence: string;
}

const statusColors: Record<ApplicationStatus, string> = {
  pending: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
  contacted: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  approved: "bg-green-500/20 text-green-400 border-green-500/30",
  rejected: "bg-red-500/20 text-red-400 border-red-500/30",
};

const postStatusColors: Record<string, string> = {
  draft: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
  published: "bg-green-500/20 text-green-400 border-green-500/30",
};

export default function Admin() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // SEO Generator state
  const [publishMode, setPublishMode] = useState<"draft" | "published">("draft");
  const [isGenerating, setIsGenerating] = useState(false);
  const [recentPosts, setRecentPosts] = useState<SeoPost[]>([]);
  const [postsLoading, setPostsLoading] = useState(false);
  const [isAddingTopics, setIsAddingTopics] = useState(false);
  const [publishingPostId, setPublishingPostId] = useState<string | null>(null);
  const [confirmPublishPost, setConfirmPublishPost] = useState<SeoPost | null>(null);
  
  // Auto-publish state
  const [seoSettings, setSeoSettings] = useState<SeoSettings | null>(null);
  const [isTogglingAutoPublish, setIsTogglingAutoPublish] = useState(false);
  const [isManualPublishing, setIsManualPublishing] = useState(false);
  
  // Edit post state
  const [editingPost, setEditingPost] = useState<SeoPost | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);

  useEffect(() => {
    checkAdminStatus();
  }, [user]);

  useEffect(() => {
    if (isAdmin) {
      fetchApplications();
      fetchRecentPosts();
      fetchSeoSettings();
    }
  }, [isAdmin]);

  const fetchSeoSettings = async () => {
    const { data, error } = await supabase
      .from("seo_settings")
      .select("*")
      .eq("id", "00000000-0000-0000-0000-000000000001")
      .maybeSingle();

    if (error) {
      console.error("Error fetching seo_settings:", error);
      return;
    }

    setSeoSettings(data);
  };

  const handleToggleAutoPublish = async (enabled: boolean) => {
    setIsTogglingAutoPublish(true);
    
    try {
      const { error } = await supabase
        .from("seo_settings")
        .update({ 
          auto_publish_enabled: enabled,
          updated_at: new Date().toISOString()
        })
        .eq("id", "00000000-0000-0000-0000-000000000001");

      if (error) {
        console.error("Error updating auto-publish:", error);
        toast.error("Failed to update setting");
        return;
      }

      setSeoSettings(prev => prev ? { ...prev, auto_publish_enabled: enabled } : null);
      toast.success(enabled ? "Auto-publish enabled" : "Auto-publish disabled");
    } catch (err) {
      console.error("Toggle error:", err);
      toast.error("Failed to update setting");
    } finally {
      setIsTogglingAutoPublish(false);
    }
  };

  const handleManualPublish = async () => {
    setIsManualPublishing(true);
    
    try {
      const { data, error } = await supabase.functions.invoke('generate-and-publish-seo-post', {
        body: { mode: 'manual' }
      });

      if (error) {
        console.error('Edge function error:', error);
        toast.error(error.message || 'Failed to publish post');
        return;
      }

      if (data.error) {
        toast.error(data.error);
        return;
      }

      if (data.validation_failed) {
        toast.error(`Validation failed: ${data.errors.join(', ')}. Post saved as draft.`);
        fetchRecentPosts();
        return;
      }

      if (data.success && data.published) {
        toast.success(`"${data.post.title}" generated and published!`);
        fetchRecentPosts();
      }
    } catch (err) {
      console.error('Manual publish error:', err);
      toast.error('Failed to publish post. Please try again.');
    } finally {
      setIsManualPublishing(false);
    }
  };

  const checkAdminStatus = async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();

    if (error) {
      console.error("Error checking admin status:", error);
      setLoading(false);
      return;
    }

    setIsAdmin(!!data);
    setLoading(false);
  };

  const fetchApplications = async () => {
    const { data, error } = await supabase
      .from("season_pass_applications")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching applications:", error);
      toast.error("Failed to load applications");
      return;
    }

    setApplications(data || []);
  };

  const fetchRecentPosts = async () => {
    setPostsLoading(true);
    const { data, error } = await supabase
      .from("seo_posts")
      .select("id, slug, title, status, published_at, created_at")
      .order("created_at", { ascending: false })
      .limit(10);

    if (error) {
      console.error("Error fetching posts:", error);
    } else {
      setRecentPosts(data || []);
    }
    setPostsLoading(false);
  };

  const updateStatus = async (id: string, newStatus: ApplicationStatus) => {
    setUpdatingId(id);
    
    const { error } = await supabase
      .from("season_pass_applications")
      .update({ status: newStatus })
      .eq("id", id);

    if (error) {
      console.error("Error updating status:", error);
      toast.error("Failed to update status");
    } else {
      toast.success(`Status updated to ${newStatus}`);
      setApplications((prev) =>
        prev.map((app) =>
          app.id === id ? { ...app, status: newStatus } : app
        )
      );
    }
    
    setUpdatingId(null);
  };

  const GENERAL_TOPICS = [
    {"topic":"What is 6 on 5 in water polo","slug":"what-is-6-on-5-in-water-polo","primary_keyword":"6 on 5 water polo","intent":"rules"},
    {"topic":"How water polo exclusions work","slug":"how-water-polo-exclusions-work","primary_keyword":"water polo exclusions","intent":"rules"},
    {"topic":"How long is a water polo game","slug":"how-long-is-a-water-polo-game","primary_keyword":"how long is a water polo game","intent":"rules"},
    {"topic":"Water polo fouls explained","slug":"water-polo-fouls-explained","primary_keyword":"water polo fouls","intent":"rules"},
    {"topic":"What happens after an exclusion in water polo","slug":"what-happens-after-an-exclusion-in-water-polo","primary_keyword":"after an exclusion water polo","intent":"rules"},
    {"topic":"Basic 6 on 5 water polo formations","slug":"basic-6-on-5-water-polo-formations","primary_keyword":"6 on 5 formations water polo","intent":"strategy"},
    {"topic":"How to defend 6 on 5 in water polo","slug":"how-to-defend-6-on-5-in-water-polo","primary_keyword":"defend 6 on 5 water polo","intent":"strategy"},
    {"topic":"What is a counterattack in water polo","slug":"what-is-a-counterattack-in-water-polo","primary_keyword":"counterattack water polo","intent":"strategy"},
    {"topic":"Press defense vs zone defense in water polo","slug":"press-defense-vs-zone-defense-in-water-polo","primary_keyword":"press vs zone water polo","intent":"strategy"},
    {"topic":"Managing substitutions during a water polo game","slug":"managing-substitutions-during-a-water-polo-game","primary_keyword":"water polo substitutions","intent":"strategy"},
    {"topic":"Water polo positions explained","slug":"water-polo-positions-explained","primary_keyword":"water polo positions","intent":"positions"},
    {"topic":"What does the center do in water polo","slug":"what-does-the-center-do-in-water-polo","primary_keyword":"center in water polo","intent":"positions"},
    {"topic":"Role of the driver in water polo","slug":"role-of-the-driver-in-water-polo","primary_keyword":"driver water polo","intent":"positions"},
    {"topic":"Water polo goalkeeper responsibilities","slug":"water-polo-goalkeeper-responsibilities","primary_keyword":"water polo goalkeeper","intent":"positions"},
    {"topic":"High school water polo season explained","slug":"high-school-water-polo-season-explained","primary_keyword":"high school water polo season","intent":"pathways"},
    {"topic":"Club vs high school water polo","slug":"club-vs-high-school-water-polo","primary_keyword":"club vs high school water polo","intent":"pathways"},
    {"topic":"College water polo recruiting timeline","slug":"college-water-polo-recruiting-timeline","primary_keyword":"water polo recruiting timeline","intent":"pathways"},
    {"topic":"Age group water polo divisions explained","slug":"age-group-water-polo-divisions-explained","primary_keyword":"age group water polo divisions","intent":"pathways"},
    {"topic":"How coaches evaluate water polo players","slug":"how-coaches-evaluate-water-polo-players","primary_keyword":"evaluate water polo players","intent":"coaching"},
    {"topic":"What stats matter most in water polo","slug":"what-stats-matter-most-in-water-polo","primary_keyword":"water polo stats that matter","intent":"coaching"},
    {"topic":"Breaking down water polo game film","slug":"breaking-down-water-polo-game-film","primary_keyword":"water polo film breakdown","intent":"coaching"},
    {"topic":"Managing playing time in tournaments","slug":"managing-playing-time-in-tournaments","primary_keyword":"playing time tournament water polo","intent":"coaching"},
    {"topic":"Teaching 6 on 5 to younger players","slug":"teaching-6-on-5-to-younger-players","primary_keyword":"teach 6 on 5 water polo","intent":"coaching"},
    {"topic":"Common mistakes new water polo coaches make","slug":"common-mistakes-new-water-polo-coaches-make","primary_keyword":"new water polo coach mistakes","intent":"coaching"}
  ];

  const handleAddGeneralTopics = async () => {
    setIsAddingTopics(true);
    
    try {
      let insertedCount = 0;
      
      for (const topic of GENERAL_TOPICS) {
        // Upsert: insert if missing, update priority if exists
        const { error } = await supabase
          .from('seo_topics')
          .upsert(
            {
              slug: topic.slug,
              topic: topic.topic,
              primary_keyword: topic.primary_keyword,
              intent: topic.intent,
              status: 'queued',
              priority: 1,
              updated_at: new Date().toISOString()
            },
            { 
              onConflict: 'slug',
              ignoreDuplicates: false 
            }
          );

        if (error) {
          console.error('Error upserting topic:', topic.slug, error);
        } else {
          insertedCount++;
        }
      }

      toast.success(`Queued ${insertedCount} general topics with high priority. Existing topics preserved.`);
      fetchRecentPosts();
    } catch (err) {
      console.error('Add topics error:', err);
      toast.error('Failed to add topics');
    } finally {
      setIsAddingTopics(false);
    }
  };

  const handleGeneratePost = async () => {
    setIsGenerating(true);
    
    try {
      const { data, error } = await supabase.functions.invoke('generate-seo-post', {
        body: { publishMode }
      });

      if (error) {
        console.error('Edge function error:', error);
        toast.error(error.message || 'Failed to generate post');
        return;
      }

      if (data.error) {
        toast.error(data.error);
        return;
      }

      if (data.success) {
        toast.success(`Post "${data.post.title}" created as ${data.post.status}`);
        fetchRecentPosts();
      }
    } catch (err) {
      console.error('Generate post error:', err);
      toast.error('Failed to generate post. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePublishPost = async (post: SeoPost) => {
    setPublishingPostId(post.id);
    
    try {
      const { error } = await supabase
        .from('seo_posts')
        .update({ 
          status: 'published',
          published_at: new Date().toISOString()
        })
        .eq('id', post.id);

      if (error) {
        console.error('Error publishing post:', error);
        toast.error('Failed to publish post');
        return;
      }

      toast.success('Published');
      fetchRecentPosts();
    } catch (err) {
      console.error('Publish error:', err);
      toast.error('Failed to publish post');
    } finally {
      setPublishingPostId(null);
      setConfirmPublishPost(null);
    }
  };

  const filteredApplications =
    filterStatus === "all"
      ? applications
      : applications.filter((app) => app.status === filterStatus);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-primary/5">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-background via-background to-primary/5 p-4">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>Access Denied</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-muted-foreground">
              You don't have admin privileges to access this page.
            </p>
            <Button onClick={() => navigate("/app")}>Go to Dashboard</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5 p-4 md:p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate("/app")}
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-2xl font-bold">Admin Dashboard</h1>
              <p className="text-muted-foreground">
                Manage applications and SEO content
              </p>
            </div>
          </div>
        </div>

        <Tabs defaultValue="applications" className="space-y-6">
          <TabsList>
            <TabsTrigger value="applications">Season Pass Applications</TabsTrigger>
            <TabsTrigger value="seo">SEO Generator</TabsTrigger>
          </TabsList>

          {/* Applications Tab */}
          <TabsContent value="applications" className="space-y-6">
            <div className="flex items-center justify-between">
              <p className="text-muted-foreground">
                {applications.length} total applications
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchApplications}
                className="gap-2"
              >
                <RefreshCw className="h-4 w-4" />
                Refresh
              </Button>
            </div>

            {/* Filters */}
            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center gap-4">
                  <span className="text-sm text-muted-foreground">Filter:</span>
                  <Select value={filterStatus} onValueChange={setFilterStatus}>
                    <SelectTrigger className="w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All</SelectItem>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="contacted">Contacted</SelectItem>
                      <SelectItem value="approved">Approved</SelectItem>
                      <SelectItem value="rejected">Rejected</SelectItem>
                    </SelectContent>
                  </Select>
                  <span className="text-sm text-muted-foreground">
                    Showing {filteredApplications.length} applications
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* Applications Table */}
            <Card>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Coach</TableHead>
                        <TableHead>Team</TableHead>
                        <TableHead>Level</TableHead>
                        <TableHead>Location</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Phone</TableHead>
                        <TableHead>Applied</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredApplications.map((app) => (
                        <TableRow key={app.id}>
                          <TableCell className="font-medium">
                            {app.coach_name}
                          </TableCell>
                          <TableCell>{app.team_name}</TableCell>
                          <TableCell>{app.level}</TableCell>
                          <TableCell>{app.city_state}</TableCell>
                          <TableCell>
                            <a
                              href={`mailto:${app.email}`}
                              className="text-primary hover:underline"
                            >
                              {app.email}
                            </a>
                          </TableCell>
                          <TableCell>
                            {app.phone_number ? (
                              <a
                                href={`tel:${app.phone_number}`}
                                className="text-primary hover:underline"
                              >
                                {app.phone_number}
                              </a>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {format(new Date(app.created_at), "MMM d, yyyy")}
                          </TableCell>
                          <TableCell>
                            <Select
                              value={app.status}
                              onValueChange={(value) =>
                                updateStatus(app.id, value as ApplicationStatus)
                              }
                              disabled={updatingId === app.id}
                            >
                              <SelectTrigger className="w-32 h-8">
                                <Badge
                                  variant="outline"
                                  className={
                                    statusColors[app.status as ApplicationStatus] ||
                                    ""
                                  }
                                >
                                  {app.status}
                                </Badge>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="pending">Pending</SelectItem>
                                <SelectItem value="contacted">Contacted</SelectItem>
                                <SelectItem value="approved">Approved</SelectItem>
                                <SelectItem value="rejected">Rejected</SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                        </TableRow>
                      ))}
                      {filteredApplications.length === 0 && (
                        <TableRow>
                          <TableCell
                            colSpan={8}
                            className="text-center text-muted-foreground py-8"
                          >
                            No applications found
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* SEO Generator Tab */}
          <TabsContent value="seo" className="space-y-6">
            {/* Automation Controls */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Zap className="h-5 w-5 text-primary" />
                  Automated Publishing
                </CardTitle>
                <CardDescription>
                  Control automatic article generation and publishing
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Auto-publish Toggle */}
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <label className="text-sm font-medium">Auto-publish weekly SEO articles</label>
                    <p className="text-xs text-muted-foreground">
                      When enabled, one article will be generated and published each week
                    </p>
                  </div>
                  <Switch
                    checked={seoSettings?.auto_publish_enabled ?? false}
                    onCheckedChange={handleToggleAutoPublish}
                    disabled={isTogglingAutoPublish || !seoSettings}
                  />
                </div>

                {/* Manual Publish Button */}
                <div className="pt-4 border-t border-border">
                  <Button 
                    onClick={handleManualPublish}
                    disabled={isManualPublishing}
                    className="gap-2"
                  >
                    {isManualPublishing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Generating & Publishing...
                      </>
                    ) : (
                      <>
                        <Zap className="h-4 w-4" />
                        Publish One Article Now (Test)
                      </>
                    )}
                  </Button>
                  <p className="text-xs text-muted-foreground mt-2">
                    Generates and publishes a single article immediately. Works even when auto-publish is off.
                  </p>
                  {isManualPublishing && (
                    <p className="text-sm text-muted-foreground mt-2">
                      This may take 30-60 seconds. The AI is writing and validating your article...
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Generator Controls */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-primary" />
                  Draft Generator
                </CardTitle>
                <CardDescription>
                  Generate articles as drafts for manual review before publishing
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Publishing Mode</label>
                    <Select 
                      value={publishMode} 
                      onValueChange={(v) => setPublishMode(v as "draft" | "published")}
                    >
                      <SelectTrigger className="w-40">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="draft">Draft</SelectItem>
                        <SelectItem value="published">Publish</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-end">
                    <Button 
                      onClick={handleGeneratePost}
                      disabled={isGenerating}
                      className="gap-2"
                    >
                      {isGenerating ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Generating...
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-4 w-4" />
                          Generate Next Post
                        </>
                      )}
                    </Button>
                  </div>
                </div>
                {isGenerating && (
                  <p className="text-sm text-muted-foreground">
                    This may take 30-60 seconds. The AI is writing your article...
                  </p>
                )}

                <div className="pt-4 border-t border-border">
                  <Button 
                    variant="outline"
                    onClick={handleAddGeneralTopics}
                    disabled={isAddingTopics}
                    className="gap-2"
                  >
                    {isAddingTopics ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Adding Topics...
                      </>
                    ) : (
                      <>
                        👉 Add & Prioritize General Water Polo Topics
                      </>
                    )}
                  </Button>
                  <p className="text-xs text-muted-foreground mt-2">
                    Adds 24 general topics with high priority (priority = 1). Existing topics are preserved.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Recent Posts */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Recent Posts</CardTitle>
                  <CardDescription>Last 10 generated articles</CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchRecentPosts}
                  disabled={postsLoading}
                  className="gap-2"
                >
                  <RefreshCw className={`h-4 w-4 ${postsLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Title</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Published</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {recentPosts.map((post) => (
                        <TableRow key={post.id}>
                          <TableCell className="font-medium max-w-xs truncate">
                            {post.title}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={postStatusColors[post.status] || ""}
                            >
                              {post.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {post.published_at 
                              ? format(new Date(post.published_at), "MMM d, yyyy")
                              : "-"
                            }
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setEditingPost(post);
                                  setIsEditDialogOpen(true);
                                }}
                                className="gap-1 h-7 text-xs"
                              >
                                <Pencil className="h-3 w-3" />
                                Edit
                              </Button>
                              {post.status === 'draft' ? (
                                <>
                                  <Link
                                    to={`/app/admin/seo/preview/${post.slug}`}
                                    className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground text-sm"
                                  >
                                    <Eye className="h-3 w-3" /> Preview
                                  </Link>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setConfirmPublishPost(post)}
                                    disabled={publishingPostId === post.id}
                                    className="gap-1 h-7 text-xs"
                                  >
                                    {publishingPostId === post.id ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      <Send className="h-3 w-3" />
                                    )}
                                    Publish
                                  </Button>
                                </>
                              ) : (
                                <Link
                                  to={`/learn/${post.slug}`}
                                  target="_blank"
                                  className="inline-flex items-center gap-1 text-primary hover:underline text-sm"
                                >
                                  View <ExternalLink className="h-3 w-3" />
                                </Link>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                      {recentPosts.length === 0 && !postsLoading && (
                        <TableRow>
                          <TableCell
                            colSpan={4}
                            className="text-center text-muted-foreground py-8"
                          >
                            No posts generated yet. Click "Generate Next Post" to create one.
                          </TableCell>
                        </TableRow>
                      )}
                      {postsLoading && (
                        <TableRow>
                          <TableCell
                            colSpan={4}
                            className="text-center text-muted-foreground py-8"
                          >
                            Loading...
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Publish Confirmation Dialog */}
      <AlertDialog open={!!confirmPublishPost} onOpenChange={() => setConfirmPublishPost(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Publish this post?</AlertDialogTitle>
            <AlertDialogDescription>
              "{confirmPublishPost?.title}" will become publicly visible at /learn/{confirmPublishPost?.slug}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => confirmPublishPost && handlePublishPost(confirmPublishPost)}
            >
              Publish
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit Post Dialog */}
      <EditSeoPostDialog
        open={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
        post={editingPost}
        onSaved={fetchRecentPosts}
      />
    </div>
  );
}
