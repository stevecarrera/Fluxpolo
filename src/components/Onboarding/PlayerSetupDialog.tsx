import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Plus, ToggleLeft, ToggleRight } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";

interface Player {
  id: string;
  jersey_number: string;
  first_name: string | null;
  last_name: string | null;
  is_goalie: boolean;
}

interface PlayerSetupDialogProps {
  teamId: string;
  onComplete: () => void;
  onSkip: () => void;
}

export function PlayerSetupDialog({ teamId, onComplete, onSkip }: PlayerSetupDialogProps) {
  const [players, setPlayers] = useState<Player[]>([]);
  const [capNumber, setCapNumber] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [isGoalie, setIsGoalie] = useState(false);
  const [showBulkAdd, setShowBulkAdd] = useState(false);
  const [bulkInput, setBulkInput] = useState("");

  useEffect(() => {
    loadPlayers();
  }, [teamId]);

  const loadPlayers = async () => {
    const { data } = await supabase
      .from("players")
      .select("*")
      .eq("team_id", teamId)
      .eq("active", true);
    
    if (data) {
      const sorted = data.sort((a: Player, b: Player) => {
        const aMatch = a.jersey_number.match(/^(\d+)([A-Z]?)$/);
        const bMatch = b.jersey_number.match(/^(\d+)([A-Z]?)$/);
        if (!aMatch || !bMatch) return 0;
        const aNum = parseInt(aMatch[1]);
        const bNum = parseInt(bMatch[1]);
        if (aNum !== bNum) return aNum - bNum;
        return aMatch[2].localeCompare(bMatch[2]);
      });
      setPlayers(sorted);
    }
  };

  const validateCapNumber = (capNum: string) => {
    const capRegex = /^[0-9]+[A-Z]?$/;
    if (!capRegex.test(capNum)) {
      return { valid: false, error: "Cap # must be a number or number with letter (e.g., 1 or 1A)" };
    }
    
    const duplicate = players.find((p) => p.jersey_number === capNum);
    if (duplicate) {
      return { valid: false, error: `Cap #${capNum} is already in use` };
    }
    
    return { valid: true };
  };

  const handleAddPlayer = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!capNumber) {
      toast.error("Please enter a cap number");
      return;
    }

    const capNum = capNumber.trim().toUpperCase();
    const validation = validateCapNumber(capNum);
    
    if (!validation.valid) {
      toast.error(validation.error);
      return;
    }

    const { error } = await supabase.from("players").insert({
      team_id: teamId,
      jersey_number: capNum,
      first_name: firstName.trim() || null,
      last_name: lastName.trim() || null,
      is_goalie: isGoalie,
      active: true,
    });

    if (error) {
      toast.error("Failed to add player");
      return;
    }

    toast.success(`Player #${capNum} added`);
    setCapNumber("");
    setFirstName("");
    setLastName("");
    setIsGoalie(false);
    loadPlayers();
  };

  const parseBulkInput = (input: string): string[] => {
    const caps: string[] = [];
    const parts = input.split(',').map(s => s.trim());
    
    for (const part of parts) {
      if (part.includes('-')) {
        const [start, end] = part.split('-').map(s => s.trim());
        const startNum = parseInt(start);
        const endNum = parseInt(end);
        
        if (!isNaN(startNum) && !isNaN(endNum)) {
          for (let i = startNum; i <= endNum; i++) {
            caps.push(i.toString());
          }
        }
      } else if (part) {
        caps.push(part.toUpperCase());
      }
    }
    
    return caps;
  };

  const handleBulkAddPlayers = async () => {
    const caps = parseBulkInput(bulkInput);
    
    if (caps.length === 0) {
      toast.error("Please enter valid cap numbers");
      return;
    }

    let addedCount = 0;
    let skippedCount = 0;

    for (const cap of caps) {
      const validation = validateCapNumber(cap);
      if (!validation.valid) {
        skippedCount++;
        continue;
      }

      const { error } = await supabase.from("players").insert({
        team_id: teamId,
        jersey_number: cap,
        first_name: null,
        last_name: null,
        is_goalie: cap === "1",
        active: true,
      });

      if (!error) {
        addedCount++;
      } else {
        skippedCount++;
      }
    }

    toast.success(`Added ${addedCount} players${skippedCount > 0 ? ` (${skippedCount} skipped)` : ''}`);
    setBulkInput("");
    setShowBulkAdd(false);
    loadPlayers();
  };

  const canContinue = players.length > 0;

  return (
    <Dialog open={true} onOpenChange={() => {}}>
      <DialogContent 
        className="sm:max-w-lg max-h-[90vh]"
        hideClose
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Add Your Players</DialogTitle>
          <DialogDescription>
            Step 2 of 3 • Build your roster ({players.length} players added)
          </DialogDescription>
          <p className="text-sm text-muted-foreground">Names are optional — cap numbers are all you need.</p>
        </DialogHeader>
        
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowBulkAdd(!showBulkAdd)}
            >
              {showBulkAdd ? "Single Add" : "Bulk Add"}
            </Button>
          </div>

          {showBulkAdd ? (
            <div className="space-y-3">
              <div className="space-y-2">
                <Label>Bulk Add Cap Numbers</Label>
                <Input
                  placeholder="e.g., 1,2,3 or 1-5"
                  value={bulkInput}
                  onChange={(e) => setBulkInput(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Enter cap numbers separated by commas, or use ranges (e.g., 1-13). Cap #1 is automatically set as goalie.
                </p>
              </div>
              <Button onClick={handleBulkAddPlayers} className="w-full">
                Add Players
              </Button>
            </div>
          ) : (
            <form onSubmit={handleAddPlayer} className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-2">
                  <Label htmlFor="cap">Cap #</Label>
                  <Input
                    id="cap"
                    placeholder="1"
                    value={capNumber}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCapNumber(val);
                      if (val.trim().toUpperCase() === "1") {
                        setIsGoalie(true);
                      }
                    }}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="firstName">First Name</Label>
                  <Input
                    id="firstName"
                    placeholder="John"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="lastName">Last Name</Label>
                  <Input
                    id="lastName"
                    placeholder="Doe"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                  />
                </div>
              </div>
              
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="isGoalie"
                  checked={isGoalie}
                  onCheckedChange={(checked) => setIsGoalie(checked as boolean)}
                />
                <Label htmlFor="isGoalie" className="text-sm font-normal">
                  Goalie
                </Label>
              </div>
              
              <Button type="submit" className="w-full">
                <Plus className="h-4 w-4 mr-2" />
                Add Player
              </Button>
            </form>
          )}

          {players.length > 0 && (
            <div className="space-y-2">
              <Label>Added Players</Label>
              <ScrollArea className="h-32 rounded-md border">
                <div className="p-3 space-y-1">
                  {players.map((player) => (
                    <div key={player.id} className="flex items-center justify-between text-sm py-1">
                      <span>
                        <span className="font-semibold">#{player.jersey_number}</span>
                        {(player.first_name || player.last_name) && (
                          <span className="ml-2 text-muted-foreground">
                            {player.first_name} {player.last_name}
                          </span>
                        )}
                        {player.is_goalie && (
                          <span className="ml-2 text-xs text-primary">(G)</span>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </div>
          )}

          <div className="flex flex-col gap-2 pt-2 border-t">
            <Button 
              onClick={onComplete} 
              disabled={!canContinue}
              className="w-full"
            >
              Continue
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
