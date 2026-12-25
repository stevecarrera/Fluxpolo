import { useState } from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";

interface ReassignOpponentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  opponent: { id: string; name: string; gameCount?: number } | null;
  availableOpponents: { id: string; name: string }[];
  onReassignAndDelete: (oldOpponentId: string, newOpponentName: string) => Promise<void>;
}

export function ReassignOpponentDialog({
  open,
  onOpenChange,
  opponent,
  availableOpponents,
  onReassignAndDelete,
}: ReassignOpponentDialogProps) {
  const [selectedOpponent, setSelectedOpponent] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setSelectedOpponent("");
    }
    onOpenChange(open);
  };

  const handleReassign = async () => {
    if (!opponent || !selectedOpponent) return;

    setIsLoading(true);
    try {
      await onReassignAndDelete(opponent.id, selectedOpponent);
      handleOpenChange(false);
    } finally {
      setIsLoading(false);
    }
  };

  // Filter out the opponent being deleted
  const filteredOpponents = availableOpponents.filter(
    (opp) => opp.id !== opponent?.id
  );

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Reassign Games & Delete Opponent</AlertDialogTitle>
          <AlertDialogDescription>
            <strong>{opponent?.name}</strong> has{" "}
            <strong>{opponent?.gameCount} game(s)</strong> associated with it.
            <br />
            <br />
            Select a different opponent to reassign these games to before deletion.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="reassign-opponent">Reassign games to:</Label>
            <Select
              value={selectedOpponent}
              onValueChange={setSelectedOpponent}
              disabled={isLoading}
            >
              <SelectTrigger id="reassign-opponent">
                <SelectValue placeholder="Select opponent" />
              </SelectTrigger>
              <SelectContent>
                {filteredOpponents.map((opp) => (
                  <SelectItem key={opp.id} value={opp.name}>
                    {opp.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <p className="text-sm text-muted-foreground">
            After reassignment, <strong>{opponent?.name}</strong> will be permanently deleted.
          </p>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isLoading}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleReassign}
            disabled={isLoading || !selectedOpponent}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {isLoading ? "Processing..." : "Reassign & Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
