import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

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

interface EditSeoPostDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  post: SeoPost | null;
  onSaved: () => void;
}

const postStatusColors: Record<string, string> = {
  draft: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
  published: "bg-green-500/20 text-green-400 border-green-500/30",
};

export function EditSeoPostDialog({
  open,
  onOpenChange,
  post,
  onSaved,
}: EditSeoPostDialogProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [contentHtml, setContentHtml] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isFetching, setIsFetching] = useState(false);

  // Fetch full post data when dialog opens
  useEffect(() => {
    if (open && post) {
      setIsFetching(true);
      supabase
        .from("seo_posts")
        .select("*")
        .eq("id", post.id)
        .single()
        .then(({ data, error }) => {
          if (error) {
            console.error("Error fetching post:", error);
            toast.error("Failed to load post data");
          } else if (data) {
            setTitle(data.title);
            setDescription(data.description || "");
            setContentHtml(data.content_html || "");
          }
          setIsFetching(false);
        });
    }
  }, [open, post]);

  const handleSave = async () => {
    if (!post) return;

    if (!title.trim()) {
      toast.error("Title is required");
      return;
    }

    if (!contentHtml.trim()) {
      toast.error("Content is required");
      return;
    }

    setIsLoading(true);

    const { error } = await supabase
      .from("seo_posts")
      .update({
        title: title.trim(),
        description: description.trim() || null,
        content_html: contentHtml,
      })
      .eq("id", post.id);

    setIsLoading(false);

    if (error) {
      console.error("Error updating post:", error);
      toast.error("Failed to save changes");
      return;
    }

    toast.success("Post updated");
    onSaved();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            Edit Post
            {post && (
              <Badge
                variant="outline"
                className={postStatusColors[post.status] || ""}
              >
                {post.status}
              </Badge>
            )}
          </DialogTitle>
        </DialogHeader>

        {isFetching ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Article title"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Meta Description</Label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief description for SEO (optional)"
                rows={2}
              />
              <p className="text-xs text-muted-foreground">
                Recommended: 150-160 characters. Currently: {description.length}
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="content">Content (HTML)</Label>
              <Textarea
                id="content"
                value={contentHtml}
                onChange={(e) => setContentHtml(e.target.value)}
                placeholder="Article content in HTML"
                rows={16}
                className="font-mono text-sm"
              />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isLoading}
          >
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={isLoading || isFetching}>
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                Saving...
              </>
            ) : (
              "Save Changes"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
