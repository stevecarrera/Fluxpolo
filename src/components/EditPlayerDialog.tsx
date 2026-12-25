import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { CapChangeInterceptDialog } from "@/components/CapChangeInterceptDialog";

interface Player {
  id: string;
  jersey_number: string;
  first_name: string | null;
  last_name: string | null;
  is_goalie: boolean;
  active: boolean;
}

interface ActiveGame {
  id: string;
  opponent: string;
}

export interface CapConflict {
  holderId: string;
  holderName: string;
  holderOriginalCap: string;
  overrideId?: string; // holder currently wears this cap via a temp override
}

interface EditPlayerDialogProps {
  player: Player;
  players: Player[];
  teamId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

export function EditPlayerDialog({
  player,
  players,
  teamId,
  open,
  onOpenChange,
  onSaved,
}: EditPlayerDialogProps) {
  const [capNumber, setCapNumber] = useState(player.jersey_number);
  const [firstName, setFirstName] = useState(player.first_name || "");
  const [lastName, setLastName] = useState(player.last_name || "");
  const [isGoalie, setIsGoalie] = useState(player.is_goalie);
  const [active, setActive] = useState(player.active);
  const [showInterceptDialog, setShowInterceptDialog] = useState(false);
  const [activeGame, setActiveGame] = useState<ActiveGame | null>(null);
  const [pendingCapChange, setPendingCapChange] = useState<string>("");
  const [capConflict, setCapConflict] = useState<CapConflict | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { toast } = useToast();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCapNumber(player.jersey_number);
    setFirstName(player.first_name || "");
    setLastName(player.last_name || "");
    setIsGoalie(player.is_goalie);
    setActive(player.active);
  }, [player]);

  const validateCapNumber = (capNum: string) => {
    // Validate format: number optionally followed by a single letter
    const capRegex = /^[0-9]+[A-Z]?$/;
    if (!capRegex.test(capNum)) {
      return { valid: false, error: "Cap # must be a number or number with letter (e.g., 1 or 1A)" };
    }
    
    // Check for duplicate cap number (exclude current player)
    const duplicate = players.find(
      (p) => p.jersey_number === capNum && p.active && p.id !== player.id
    );
    
    if (duplicate) {
      return { valid: false, error: `Cap #${capNum} is already in use` };
    }
    
    return { valid: true };
  };

  const checkForActiveGames = async (): Promise<ActiveGame | null> => {
    if (!teamId) return null;
    
    const { data } = await supabase
      .from("games")
      .select("id, opponent")
      .eq("team_id", teamId)
      .eq("status", "in_progress")
      .limit(1)
      .maybeSingle();
    
    return data as ActiveGame | null;
  };

  const savePlayerPermanently = async (capNum: string) => {
    const { error } = await supabase
      .from("players")
      .update({
        jersey_number: capNum,
        first_name: firstName.trim() || null,
        last_name: lastName.trim() || null,
        is_goalie: isGoalie,
        active: active,
      })
      .eq("id", player.id);

    if (error) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } else {
      toast({
        title: "Success",
        description: "Player updated successfully",
      });
      onSaved();
      onOpenChange(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const { count, error: countErr } = await supabase
        .from("stat_events")
        .select("id", { count: "exact", head: true })
        .eq("player_id", player.id);
      if (countErr) throw countErr;
      if ((count ?? 0) > 0) {
        toast({
          title: "Can't delete this player",
          description: "This player has stats in past games. Uncheck \"Active\" to hide them from your roster instead — their history stays intact.",
          variant: "destructive",
        });
        return;
      }
      const label = `#${player.jersey_number}${player.first_name ? " " + player.first_name : ""}`;
      if (!window.confirm(`Delete ${label} from your roster? This can't be undone.`)) return;
      await supabase.from("game_cap_overrides").delete().eq("player_id", player.id);
      const { error } = await supabase.from("players").delete().eq("id", player.id);
      if (error) throw error;
      toast({ title: "Player deleted", description: `${label} was removed from your roster` });
      onSaved();
      onOpenChange(false);
    } catch (e: any) {
      toast({ title: "Error", description: e.message ?? "Could not delete player", variant: "destructive" });
    } finally {
      setDeleting(false);
    }
  };

  const handleSave = async () => {
    if (!capNumber) {
      toast({
        title: "Error",
        description: "Please enter a cap number",
        variant: "destructive",
      });
      return;
    }

    const capNum = capNumber.trim().toUpperCase();
    const capIsChanging = capNum !== player.jersey_number;
    const game = capIsChanging ? await checkForActiveGames() : null;

    if (!game) {
      const validation = validateCapNumber(capNum);
      if (!validation.valid) {
        toast({ title: "Error", description: validation.error, variant: "destructive" });
        return;
      }
    } else {
      if (!/^[0-9]+[A-Z]?$/.test(capNum)) {
        toast({ title: "Error", description: "Cap # must be a number or number with letter (e.g., 1 or 1A)", variant: "destructive" });
        return;
      }
      // Who currently wears this cap in this game?
      const { data: overrides } = await supabase
        .from("game_cap_overrides")
        .select("id, player_id, temporary_jersey_number")
        .eq("game_id", game.id);
      const ovr = (overrides || []) as { id: string; player_id: string; temporary_jersey_number: string }[];
      const nameOf = (p: Player) => [p.first_name, p.last_name].filter(Boolean).join(" ") || `Player #${p.jersey_number}`;
      let conflict: CapConflict | null = null;
      const tempHolder = ovr.find((o) => o.temporary_jersey_number === capNum && o.player_id !== player.id);
      if (tempHolder) {
        const hp = players.find((p) => p.id === tempHolder.player_id);
        conflict = {
          holderId: tempHolder.player_id,
          holderName: hp ? nameOf(hp) : "another player",
          holderOriginalCap: hp?.jersey_number || "",
          overrideId: tempHolder.id,
        };
      } else {
        const rosterHolder = players.find(
          (p) => p.active && p.id !== player.id && p.jersey_number === capNum && !ovr.some((o) => o.player_id === p.id)
        );
        if (rosterHolder) {
          conflict = { holderId: rosterHolder.id, holderName: nameOf(rosterHolder), holderOriginalCap: rosterHolder.jersey_number };
        }
      }
      setCapConflict(conflict);
      setActiveGame(game);
      setPendingCapChange(capNum);
      setShowInterceptDialog(true);
      return;
    }

    // No active game or cap not changing - save permanently
    await savePlayerPermanently(capNum);
  };

  const handleTemporaryChange = () => {
    // Temporary change was saved in the intercept dialog
    // Just save the other fields (name, goalie, active) without changing jersey_number
    saveOtherFieldsOnly();
  };

  const handlePermanentChange = async () => {
    // Save all changes including cap number
    await savePlayerPermanently(pendingCapChange);
  };

  const saveOtherFieldsOnly = async () => {
    // Save name/goalie/active changes without changing jersey_number
    const { error } = await supabase
      .from("players")
      .update({
        first_name: firstName.trim() || null,
        last_name: lastName.trim() || null,
        is_goalie: isGoalie,
        active: active,
      })
      .eq("id", player.id);

    if (error) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } else {
      onSaved();
      onOpenChange(false);
    }
  };

  const playerDisplayName = player.last_name || player.first_name || `Player #${player.jersey_number}`;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          ref={dialogRef}
          tabIndex={-1}
          className="max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 sm:max-w-lg"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            dialogRef.current?.focus();
          }}
        >
          <DialogHeader className="px-6 pb-2 pt-6">
            <DialogTitle>Edit Player</DialogTitle>
          </DialogHeader>
          <div className="min-h-0 space-y-4 overflow-y-auto px-6 py-4 overscroll-contain">
            <div className="space-y-2">
              <Label htmlFor="edit-cap">Cap Number</Label>
              <Input
                id="edit-cap"
                type="text"
                inputMode="text"
                value={capNumber}
                onChange={(e) => setCapNumber(e.target.value.toUpperCase())}
                placeholder="e.g., 1 or 1A"
                maxLength={4}
                className="text-lg"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-firstname">First Name (optional)</Label>
              <Input
                id="edit-firstname"
                type="text"
                inputMode="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="text-lg"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-lastname">Last Name (optional)</Label>
              <Input
                id="edit-lastname"
                type="text"
                inputMode="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="text-lg"
              />
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox
                id="edit-goalie"
                checked={isGoalie}
                onCheckedChange={(checked) => setIsGoalie(checked as boolean)}
              />
              <Label htmlFor="edit-goalie">Goalie</Label>
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox
                id="edit-active"
                checked={active}
                onCheckedChange={(checked) => setActive(checked as boolean)}
              />
              <Label htmlFor="edit-active">Active</Label>
            </div>
          </div>
          <DialogFooter className="shrink-0 border-t bg-background px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 gap-2">
            <Button variant="destructive" className="sm:mr-auto" onClick={handleDelete} disabled={deleting}>
              {deleting ? "Checking..." : "Delete Player"}
            </Button>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {activeGame && (
        <CapChangeInterceptDialog
          open={showInterceptDialog}
          onOpenChange={setShowInterceptDialog}
          playerId={player.id}
          playerName={playerDisplayName}
          originalCapNumber={player.jersey_number}
          newCapNumber={pendingCapChange}
          activeGame={activeGame}
          onTemporaryChange={handleTemporaryChange}
          onPermanentChange={handlePermanentChange}
          conflict={capConflict}
        />
      )}
    </>
  );
}
