import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PlayerTile } from "./PlayerTile";
import type { DbPlayer } from "@/types/database";

interface GoalieCapSelectionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fieldPlayer: DbPlayer | null;
  players: DbPlayer[];
  onGoalieSelect: (goalie: DbPlayer) => void;
}

export function GoalieCapSelectionDialog({ 
  open, 
  onOpenChange, 
  fieldPlayer,
  players,
  onGoalieSelect 
}: GoalieCapSelectionDialogProps) {
  // Filter to show only goalies
  const goalies = players.filter(p => p.is_goalie);

  const handleGoalieSelect = (goalie: DbPlayer) => {
    onGoalieSelect(goalie);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {fieldPlayer 
              ? `Which goalie cap is #${fieldPlayer.jersey_number} wearing?`
              : "Select goalie cap"}
          </DialogTitle>
          <DialogDescription>
            {fieldPlayer
              ? `Select the original goalie whose cap Player #${fieldPlayer.jersey_number} is wearing`
              : "Select the goalie cap number"}
          </DialogDescription>
        </DialogHeader>
        
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 p-4">
          {goalies.map((goalie) => (
            <PlayerTile
              key={goalie.id}
              player={goalie}
              onClick={() => handleGoalieSelect(goalie)}
            />
          ))}
        </div>
        
        {goalies.length === 0 && (
          <div className="text-center text-muted-foreground py-8">
            No goalies found. Add a goalie in Settings.
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
