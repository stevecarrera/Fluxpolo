import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Plus, Edit, ToggleLeft, ToggleRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { EditPlayerDialog } from "@/components/EditPlayerDialog";

interface Player {
  id: string;
  jersey_number: string;
  first_name: string | null;
  last_name: string | null;
  is_goalie: boolean;
  active: boolean;
}

interface PlayerManagementProps {
  teamId: string | null;
}

export function PlayerManagement({ teamId }: PlayerManagementProps) {
  const [players, setPlayers] = useState<Player[]>([]);
  const [capNumber, setCapNumber] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [isGoalie, setIsGoalie] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);
  const [showBulkAdd, setShowBulkAdd] = useState(false);
  const [bulkInput, setBulkInput] = useState("");
  const { toast } = useToast();

  useEffect(() => {
    if (teamId) {
      loadPlayers();
    }
  }, [teamId]);

  const loadPlayers = async () => {
    if (!teamId) return;
    const { data } = await (supabase.from as any)("players")
      .select("*")
      .eq("team_id", teamId);
    
    if (data) {
      // Custom sort: numeric part first, then letter suffix
      const sorted = data.sort((a: Player, b: Player) => {
        const aMatch = a.jersey_number.match(/^(\d+)([A-Z]?)$/);
        const bMatch = b.jersey_number.match(/^(\d+)([A-Z]?)$/);
        
        if (!aMatch || !bMatch) return 0;
        
        const aNum = parseInt(aMatch[1]);
        const bNum = parseInt(bMatch[1]);
        
        // Sort by number first
        if (aNum !== bNum) return aNum - bNum;
        
        // Then by letter (empty string comes before 'A')
        return aMatch[2].localeCompare(bMatch[2]);
      });
      
      setPlayers(sorted);
    }
  };

  const validateCapNumber = (capNum: string, excludePlayerId?: string) => {
    // Validate format: number optionally followed by letter
    const capRegex = /^[0-9]+[A-Z]?$/;
    if (!capRegex.test(capNum)) {
      return { valid: false, error: "Cap # must be a number or number with letter (e.g., 1 or 1A)" };
    }
    
    // Check for duplicates
    const duplicate = players.find(
      (p) => p.jersey_number === capNum && p.active && p.id !== excludePlayerId
    );
    
    if (duplicate) {
      return { 
        valid: false, 
        error: `Cap #${capNum} is already in use` 
      };
    }
    
    return { valid: true };
  };

  const handleAddPlayer = async () => {
    if (!teamId) {
      toast({
        title: "Error",
        description: "No team found. Please create a team first.",
        variant: "destructive",
      });
      return;
    }

    if (!capNumber) {
      toast({
        title: "Error",
        description: "Please enter a cap number",
        variant: "destructive",
      });
      return;
    }

    const capNum = capNumber.trim().toUpperCase();
    const validation = validateCapNumber(capNum);
    
    if (!validation.valid) {
      toast({
        title: "Error",
        description: validation.error,
        variant: "destructive",
      });
      return;
    }

    const { error } = await (supabase.from as any)("players").insert({
      team_id: teamId,
      jersey_number: capNum,
      first_name: firstName.trim() || null,
      last_name: lastName.trim() || null,
      is_goalie: isGoalie,
      active: true,
    });

    if (error) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } else {
      toast({ title: "Success", description: "Player added" });
      setCapNumber("");
      setFirstName("");
      setLastName("");
      setIsGoalie(false);
      loadPlayers();
    }
  };

  const handleToggleActive = async (player: Player) => {
    const { error } = await (supabase.from as any)("players")
      .update({ active: !player.active })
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
        description: `Player ${player.active ? "deactivated" : "activated"}`,
      });
      loadPlayers();
    }
  };

  const parseBulkInput = (input: string): { jerseyNumbers: string[]; errors: string[] } => {
    const jerseyNumbers: string[] = [];
    const errors: string[] = [];
    
    const items = input.split(',').map(item => item.trim().toUpperCase()).filter(Boolean);
    
    for (const item of items) {
      // Check if it's a range (e.g., "2-18")
      const rangeMatch = item.match(/^(\d+)-(\d+)$/);
      if (rangeMatch) {
        const start = parseInt(rangeMatch[1]);
        const end = parseInt(rangeMatch[2]);
        
        if (start >= end) {
          errors.push(`Invalid range: ${item}`);
          continue;
        }
        
        for (let i = start; i <= end; i++) {
          jerseyNumbers.push(i.toString());
        }
      } else {
        // Single number or number with letter
        const capRegex = /^[0-9]+[A-Z]?$/;
        if (capRegex.test(item)) {
          jerseyNumbers.push(item);
        } else {
          errors.push(`Invalid format: ${item}`);
        }
      }
    }
    
    return { jerseyNumbers, errors };
  };

  const handleBulkAddPlayers = async () => {
    if (!teamId) {
      toast({
        title: "Error",
        description: "No team found. Please create a team first.",
        variant: "destructive",
      });
      return;
    }

    if (!bulkInput.trim()) {
      toast({
        title: "Error",
        description: "Please enter jersey numbers",
        variant: "destructive",
      });
      return;
    }

    const { jerseyNumbers, errors } = parseBulkInput(bulkInput);
    
    if (errors.length > 0) {
      toast({
        title: "Parsing Errors",
        description: errors.join(", "),
        variant: "destructive",
      });
      return;
    }

    if (jerseyNumbers.length === 0) {
      toast({
        title: "Error",
        description: "No valid jersey numbers found",
        variant: "destructive",
      });
      return;
    }

    // Check for duplicates against existing players
    const activePlayerNumbers = players.filter(p => p.active).map(p => p.jersey_number);
    const duplicates: string[] = [];
    const toAdd: string[] = [];

    for (const num of jerseyNumbers) {
      if (activePlayerNumbers.includes(num)) {
        duplicates.push(num);
      } else {
        toAdd.push(num);
      }
    }

    if (toAdd.length === 0) {
      toast({
        title: "No Players Added",
        description: "All jersey numbers are already in use",
        variant: "destructive",
      });
      return;
    }

    // Batch insert players
    const playersToInsert = toAdd.map(num => ({
      team_id: teamId,
      jersey_number: num,
      first_name: null,
      last_name: null,
      is_goalie: num === "1",
      active: true,
    }));

    const { error } = await (supabase.from as any)("players").insert(playersToInsert);

    if (error) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } else {
      const message = duplicates.length > 0
        ? `Added ${toAdd.length} players. Skipped ${duplicates.length} duplicates: ${duplicates.join(", ")}`
        : `Added ${toAdd.length} players successfully`;
      
      toast({
        title: "Success",
        description: message,
      });
      
      setBulkInput("");
      loadPlayers();
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-card p-4 rounded-lg border space-y-3">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-semibold">
            {showBulkAdd ? "Bulk Add Players" : "Add New Player"}
          </h3>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowBulkAdd(!showBulkAdd)}
          >
            {showBulkAdd ? "Single Add" : "Bulk Add"}
          </Button>
        </div>

        {showBulkAdd ? (
          <>
            <div className="space-y-2">
              <Label htmlFor="bulkInput" className="text-sm text-muted-foreground">
                Enter jersey numbers separated by commas. Use ranges like '2-18'. Cap #1 is automatically set as goalie.
                <br />
                Example: 1, 1A, 2-18, 20
              </Label>
              <textarea
                id="bulkInput"
                className="w-full min-h-[100px] p-3 rounded-md border border-input bg-background text-sm"
                placeholder="1, 1A, 2-18"
                value={bulkInput}
                onChange={(e) => setBulkInput(e.target.value)}
              />
            </div>
            <Button onClick={handleBulkAddPlayers} className="w-full">
              <Plus className="h-4 w-4 mr-2" />
              Add Players
            </Button>
          </>
        ) : (
          <>
            <Input
              type="text"
              inputMode="text"
              placeholder="Cap # (e.g., 1 or 1A)"
              value={capNumber}
              onChange={(e) => {
                const val = e.target.value.toUpperCase();
                setCapNumber(val);
                if (val.trim() === "1") {
                  setIsGoalie(true);
                }
              }}
              maxLength={4}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                type="text"
                inputMode="text"
                placeholder="First Name (optional)"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
              <Input
                type="text"
                inputMode="text"
                placeholder="Last Name (optional)"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox
                id="isGoalie"
                checked={isGoalie}
                onCheckedChange={(checked) => setIsGoalie(checked as boolean)}
              />
              <Label htmlFor="isGoalie">Goalie</Label>
            </div>
            <Button onClick={handleAddPlayer} className="w-full">
              <Plus className="h-4 w-4 mr-2" />
              Add Player
            </Button>
          </>
        )}
      </div>

      <div className="space-y-2">
        {players.map((player) => (
          <Card
            key={player.id}
            className={`p-3 flex items-center justify-between ${
              !player.active ? "opacity-60" : ""
            }`}
          >
            <div className="flex items-center gap-3">
              <span className="font-bold text-lg text-primary">
                #{player.jersey_number}
              </span>
              <div>
                <div className="font-medium">
                  {player.first_name && player.last_name 
                    ? `${player.first_name} ${player.last_name}`
                    : player.last_name || player.first_name || `Player #${player.jersey_number}`}
                  {player.is_goalie && (
                    <span className="ml-2 text-xs font-medium text-secondary">
                      GK
                    </span>
                  )}
                </div>
                {player.active ? (
                  <span className="text-xs text-green-600 font-medium">
                    Active
                  </span>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    Inactive
                  </span>
                )}
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setEditingPlayer(player)}
              >
                <Edit className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => handleToggleActive(player)}
              >
                {player.active ? (
                  <ToggleRight className="h-5 w-5 text-green-600" />
                ) : (
                  <ToggleLeft className="h-5 w-5 text-muted-foreground" />
                )}
              </Button>
            </div>
          </Card>
        ))}
        {players.length === 0 && (
          <div className="text-center text-muted-foreground py-8">
            No players added yet
          </div>
        )}
      </div>

      {editingPlayer && teamId && (
        <EditPlayerDialog
          player={editingPlayer}
          players={players}
          teamId={teamId}
          open={!!editingPlayer}
          onOpenChange={(open) => !open && setEditingPlayer(null)}
          onSaved={loadPlayers}
        />
      )}
    </div>
  );
}
