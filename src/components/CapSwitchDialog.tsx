import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PlayerTile } from "./PlayerTile";
import type { DbPlayer } from "@/types/database";

interface CapSwitchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  players: DbPlayer[];
  onCapSelect: (capNumber: string) => void;
}

export function CapSwitchDialog({ open, onOpenChange, players, onCapSelect }: CapSwitchDialogProps) {
  // Filter to show only field players (not goalies)
  const fieldPlayers = players.filter(p => !p.is_goalie);

  const handlePlayerSelect = (player: DbPlayer) => {
    onCapSelect(player.jersey_number);
    // Don't close yet - parent will open second dialog
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>7v6 Mode: Select Field Player</DialogTitle>
          <DialogDescription>
            Which field player is now the goalie?
          </DialogDescription>
        </DialogHeader>
        
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 p-4">
          {fieldPlayers.map((player) => (
            <PlayerTile
              key={player.id}
              player={player}
              onClick={() => handlePlayerSelect(player)}
            />
          ))}
        </div>
        
        {fieldPlayers.length === 0 && (
          <div className="text-center text-muted-foreground py-8">
            No field players found.
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
