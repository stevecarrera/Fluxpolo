import { useState, useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { getShowGoalsByPhase } from "@/hooks/useShowGoalsByPhase";
import { Loader2, Download, Copy, Check, FileText } from "lucide-react";
import { UnsyncedExportWarning } from "@/components/UnsyncedExportWarning";
import { parseLocalDate } from "@/lib/dateUtils";

interface ExportGamePdfDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  gameId: string;
  game?: {
    opponent: string;
    date: string;
  };
  teamName: string;
}

export function ExportGamePdfDialog({
  open,
  onOpenChange,
  gameId,
  game,
  teamName,
}: ExportGamePdfDialogProps) {
  const { toast } = useToast();
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Detect touch device to avoid keyboard triggers
  const isTouchDevice = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  }, []);

  const handleGenerate = async () => {
    setLoading(true);
    setDownloadUrl(null);

    try {
      const { data, error } = await supabase.functions.invoke("generate-game-pdf", {
        body: {
          gameId,
          teamName,
          showPhase: getShowGoalsByPhase(user?.id),
        },
      });

      if (error) {
        throw error;
      }

      if (data?.downloadUrl) {
        setDownloadUrl(data.downloadUrl);
        toast({
          title: "PDF generated!",
          description: "Your download link is ready",
        });
      } else {
        throw new Error("No download URL returned");
      }
    } catch (error: any) {
      console.error("[ExportGamePdfDialog] Error:", error);
      toast({
        title: "Export failed",
        description: error.message || "Failed to generate PDF",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCopyLink = async () => {
    if (!downloadUrl) return;
    
    try {
      await navigator.clipboard.writeText(downloadUrl);
      setCopied(true);
      toast({
        title: "Link copied!",
        description: "Paste it in your browser or share with others",
      });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({
        title: "Copy failed",
        description: "Please select and copy the link manually",
        variant: "destructive",
      });
    }
  };

  const handleDownload = () => {
    if (downloadUrl) {
      window.open(downloadUrl, "_blank");
    }
  };

  const handleClose = () => {
    setDownloadUrl(null);
    setCopied(false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Export Game Stats PDF
          </DialogTitle>
          <DialogDescription>
            {game && (
              <span>
                vs {game.opponent} - {parseLocalDate(game.date).toLocaleDateString()}
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        <UnsyncedExportWarning gameId={gameId} />

        <div className="space-y-4 py-4">
          {!downloadUrl ? (
            <p className="text-sm text-muted-foreground">
              Generate a PDF with game scores, period breakdown, and player statistics.
            </p>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Your PDF is ready! Link valid for 7 days.
              </p>
              {isTouchDevice ? (
                // Touch device: non-focusable display to avoid keyboard
                <div className="flex gap-2">
                  <div className="flex-1 bg-muted p-3 rounded-md text-xs break-all select-all overflow-hidden">
                    {downloadUrl}
                  </div>
                  <Button
                    onClick={handleCopyLink}
                    className="shrink-0"
                  >
                    {copied ? (
                      <Check className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <>
                        <Copy className="h-4 w-4 mr-2" />
                        Copy
                      </>
                    )}
                  </Button>
                </div>
              ) : (
                // Desktop: keep existing Input for convenient select-all
                <div className="flex gap-2">
                  <Input
                    readOnly
                    value={downloadUrl}
                    className="text-xs"
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={handleCopyLink}
                    className="shrink-0"
                  >
                    {copied ? (
                      <Check className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={loading}>
            {downloadUrl ? "Close" : "Cancel"}
          </Button>
          {!downloadUrl ? (
            <Button onClick={handleGenerate} disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <FileText className="h-4 w-4 mr-2" />
                  Generate PDF
                </>
              )}
            </Button>
          ) : (
            <Button onClick={handleDownload}>
              <Download className="h-4 w-4 mr-2" />
              Download PDF
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
