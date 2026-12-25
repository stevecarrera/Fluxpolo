import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { RefreshCw, Check } from "lucide-react";
import type { CapConflict } from "@/components/EditPlayerDialog";

interface ActiveGame {
  id: string;
  opponent: string;
}

interface CapChangeInterceptDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  playerId: string;
  playerName: string;
  originalCapNumber: string;
  newCapNumber: string;
  activeGame: ActiveGame;
  onTemporaryChange: () => void;
  onPermanentChange: () => void;
  conflict?: CapConflict | null;
}

export function CapChangeInterceptDialog({
  open,
  onOpenChange,
  playerId,
  playerName,
  originalCapNumber,
  newCapNumber,
  activeGame,
  onTemporaryChange,
  onPermanentChange,
  conflict,
}: CapChangeInterceptDialogProps) {
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  const handleTemporary = async () => {
    setSaving(true);
    try {
      // Hand the cap over: free it from whoever currently wears it this game
      if (conflict) {
        if (conflict.overrideId) {
          // Temp holder goes back to their own cap
          const { error } = await supabase.from("game_cap_overrides" as any).delete().eq("id", conflict.overrideId);
          if (error) throw error;
        } else {
          // Rostered holder (e.g. absent goalie) is set aside for this game
          const { error } = await supabase.from("game_cap_overrides" as any).insert({
            game_id: activeGame.id,
            player_id: conflict.holderId,
            original_jersey_number: conflict.holderOriginalCap,
            temporary_jersey_number: `${conflict.holderOriginalCap}-OUT`,
          });
          if (error) throw error;
        }
      }
      // Check if override already exists for this player/game
      const { data: existing } = await supabase
        .from("game_cap_overrides" as any)
        .select("id")
        .eq("game_id", activeGame.id)
        .eq("player_id", playerId)
        .maybeSingle();

      if (existing) {
        // Update existing override
        const { error } = await supabase
          .from("game_cap_overrides" as any)
          .update({
            temporary_jersey_number: newCapNumber,
          })
          .eq("id", (existing as any).id);

        if (error) throw error;
      } else {
        // Create new override
        const { error } = await supabase
          .from("game_cap_overrides" as any)
          .insert({
            game_id: activeGame.id,
            player_id: playerId,
            original_jersey_number: originalCapNumber,
            temporary_jersey_number: newCapNumber,
          });

        if (error) throw error;
      }

      toast({
        title: "Temporary cap change saved",
        description: `${playerName || `Player #${originalCapNumber}`} will wear #${newCapNumber} for this game only`,
      });
      
      onTemporaryChange();
      onOpenChange(false);
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePermanent = () => {
    onPermanentChange();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Cap Number Change</DialogTitle>
          <DialogDescription>
            Changing #{originalCapNumber} → #{newCapNumber} for {playerName || `Player #${originalCapNumber}`}
          </DialogDescription>
        </DialogHeader>
        
        <div className="py-2">
          {conflict && (
            <p className="text-sm mb-3 rounded-md border bg-muted p-3">
              #{newCapNumber} belongs to <span className="font-semibold">{conflict.holderName}</span>.
              {conflict.overrideId
                ? ` Choosing temporary gives it to ${playerName} and ${conflict.holderName} goes back to #${conflict.holderOriginalCap}.`
                : ` Choosing temporary gives it to ${playerName} for this game only.`}
            </p>
          )}
          <p className="text-sm text-muted-foreground mb-4">
            You have an active game vs <span className="font-semibold text-foreground">{activeGame.opponent}</span>. Is this change:
          </p>
          
          <div className="space-y-3">
            <Button
              variant="outline"
              className="w-full h-auto py-3 px-4 justify-start text-left"
              onClick={handleTemporary}
              disabled={saving}
            >
              <RefreshCw className="h-5 w-5 mr-3 text-primary shrink-0" />
              <div>
                <div className="font-medium">Temporary - just for this game</div>
                <div className="text-xs text-muted-foreground">
                  Cap will revert after game ends
                </div>
              </div>
            </Button>
            
            <Button
              variant="outline"
              className="w-full h-auto py-3 px-4 justify-start text-left"
              onClick={handlePermanent}
              disabled={saving || !!conflict}
            >
              <Check className="h-5 w-5 mr-3 text-green-600 shrink-0" />
              <div>
                <div className="font-medium">Permanent - update roster</div>
                <div className="text-xs text-muted-foreground">
                  Changes cap for all future games
                </div>
              </div>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
