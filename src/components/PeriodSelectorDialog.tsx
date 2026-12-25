import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useState } from "react";

interface PeriodSelectorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  periods: { id: string; period_number: number }[];
  currentPeriodId: string;
  onSelectPeriod: (periodId: string) => void;
  periodScores: { period_id: string; team_score: number; opponent_score: number; period_number: number }[];
  gameId: string;
  onPeriodDeleted?: () => void;
}

export function PeriodSelectorDialog({
  open,
  onOpenChange,
  periods,
  currentPeriodId,
  onSelectPeriod,
  periodScores,
  gameId,
  onPeriodDeleted,
}: PeriodSelectorDialogProps) {
  const [deletingPeriodId, setDeletingPeriodId] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const { toast } = useToast();
  const getPeriodLabel = (num: number) => {
    if (num <= 4) return `Q${num}`;
    return `OT${num - 4}`;
  };

  const getScoreForPeriod = (periodId: string) => {
    const score = periodScores.find(ps => ps.period_id === periodId);
    if (score) {
      return `${score.team_score}-${score.opponent_score}`;
    }
    return "0-0";
  };

  const canDeletePeriod = async (period: { id: string; period_number: number }) => {
    // Can only delete periods beyond Q4
    if (period.period_number <= 4) return false;
    
    // Can only delete the last period
    const maxPeriod = Math.max(...periods.map(p => p.period_number));
    if (period.period_number !== maxPeriod) return false;
    
    // Check if period has any stat events
    const { data } = await supabase
      .from("stat_events")
      .select("id")
      .eq("period_id", period.id)
      .limit(1);
    
    return !data || data.length === 0;
  };

  const handleDeleteClick = async (period: { id: string; period_number: number }) => {
    const canDelete = await canDeletePeriod(period);
    if (!canDelete) {
      toast({
        title: "Cannot Delete Period",
        description: "Can only delete empty overtime periods that are last in the sequence",
        variant: "destructive",
      });
      return;
    }
    setDeletingPeriodId(period.id);
    setShowDeleteConfirm(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingPeriodId) return;

    // Delete from period_scores first
    await supabase
      .from("period_scores")
      .delete()
      .eq("period_id", deletingPeriodId);

    // Delete the period
    const { error } = await supabase
      .from("periods")
      .delete()
      .eq("id", deletingPeriodId);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to delete period",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Period Deleted",
        description: "Overtime period has been removed",
      });
      setShowDeleteConfirm(false);
      setDeletingPeriodId(null);
      onPeriodDeleted?.();
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Select Quarter</DialogTitle>
          <DialogDescription>
            Jump to any quarter to view or edit stats
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 py-4">
          {periods.map((period) => (
            <div key={period.id} className="flex gap-2">
              <Button
                variant={period.id === currentPeriodId ? "default" : "outline"}
                className="flex-1 justify-between"
                onClick={() => {
                  onSelectPeriod(period.id);
                  onOpenChange(false);
                }}
              >
                <span className="font-semibold">{getPeriodLabel(period.period_number)}</span>
                <Badge variant={period.id === currentPeriodId ? "secondary" : "outline"}>
                  {getScoreForPeriod(period.id)}
                </Badge>
              </Button>
              {period.period_number > 4 && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteClick(period);
                  }}
                  className="text-destructive hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          ))}
        </div>
      </DialogContent>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Overtime Period?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this overtime period. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => {
              setShowDeleteConfirm(false);
              setDeletingPeriodId(null);
            }}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
