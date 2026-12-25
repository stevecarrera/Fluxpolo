import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SkipDetailsBar } from "@/components/SkipDetailsBar";
import { Button } from "@/components/ui/button";

interface Player {
  id: string;
  jersey_number: string;
  first_name: string | null;
  last_name: string | null;
  is_goalie: boolean;
}

interface AssistSelectionDialogProps {
  open: boolean;
  onClose: () => void;
  onSelectAssist: (playerId: string) => void;
  players: Player[];
  scorerId: string;
}

export function AssistSelectionDialog({
  open,
  onClose,
  onSelectAssist,
  players,
  scorerId,
}: AssistSelectionDialogProps) {
  // Filter out the goal scorer and show only active players
  const availablePlayers = players.filter(p => p.id !== scorerId);

  const handleSkip = () => {
    onClose();
  };

  const handleSelectPlayer = (playerId: string) => {
    onSelectAssist(playerId);
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Was there an assist?</DialogTitle>
          <DialogDescription>
            Select the player who assisted the goal, or skip if there was no assist.
          </DialogDescription>
        </DialogHeader>

        <SkipDetailsBar onClick={handleSkip} label="No Assist — Skip" />

        <div className="grid grid-cols-3 gap-2 max-h-[300px] overflow-y-auto py-2">
          {availablePlayers.map((player) => (
            <Button
              key={player.id}
              variant="outline"
              className="h-20 flex flex-col items-center justify-center gap-1"
              onClick={() => handleSelectPlayer(player.id)}
            >
              <div className="text-2xl font-bold">#{player.jersey_number}</div>
              <div className="text-xs text-muted-foreground truncate max-w-full">
                {player.last_name || `Player #${player.jersey_number}`}
              </div>
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
