import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

interface TeamSetupDialogProps {
  onComplete: () => void;
  onSkip: () => void;
}

export function TeamSetupDialog({ onComplete, onSkip }: TeamSetupDialogProps) {
  const [teamName, setTeamName] = useState("");
  const [level, setLevel] = useState("");
  const [season, setSeason] = useState("");
  const [loading, setLoading] = useState(false);
  const { user } = useAuth();

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user) {
      toast.error("You must be logged in");
      return;
    }

    if (!teamName || !level || !season) {
      toast.error("Please fill in all fields");
      return;
    }

    setLoading(true);

    try {
      const { data, error: createError } = await supabase.rpc('create_team_with_owner', {
        team_name: teamName,
        team_level: level,
        team_season: season,
        owner_id: user.id
      });

      if (createError) {
        console.error("Team creation error:", createError);
        throw new Error(createError.message || "Failed to create team. Please try again.");
      }

      if (!data) {
        throw new Error("Team was not created. Please check your connection and try again.");
      }

      toast.success("Team created successfully!");
      onComplete();
    } catch (error: any) {
      console.error("Error creating team:", error);
      const errorMessage = error.message || "Failed to create team. Please check your connection and try again.";
      toast.error(errorMessage, {
        duration: 5000,
        action: {
          label: "Retry",
          onClick: () => handleCreateTeam(e)
        }
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={true} onOpenChange={() => {}}>
      <DialogContent 
        className="sm:max-w-md"
        hideClose
        onEscapeKeyDown={(e) => e.preventDefault()} 
        onPointerDownOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Create Your Team</DialogTitle>
          <DialogDescription>
            Step 1 of 3 • Set up your team details
          </DialogDescription>
        </DialogHeader>
        
        <form onSubmit={handleCreateTeam} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="teamName">Team Name</Label>
            <Input
              id="teamName"
              placeholder="e.g., Blue Waves"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              required
              disabled={loading}
            />
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="level">Level</Label>
            <Select value={level} onValueChange={setLevel} required disabled={loading}>
              <SelectTrigger>
                <SelectValue placeholder="Select level" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="14U">14U</SelectItem>
                <SelectItem value="16U">16U</SelectItem>
                <SelectItem value="18U">18U</SelectItem>
                <SelectItem value="Varsity">Varsity</SelectItem>
                <SelectItem value="JV">JV</SelectItem>
                <SelectItem value="Club">Club</SelectItem>
                <SelectItem value="College">College</SelectItem>
                <SelectItem value="Community College">Community College (CCCAA/3C2A)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="season">Season</Label>
            <Input
              id="season"
              placeholder="e.g., 2024-25"
              value={season}
              onChange={(e) => setSeason(e.target.value)}
              required
              disabled={loading}
            />
          </div>
          
          <div className="flex flex-col gap-2 pt-2">
            <Button type="submit" disabled={loading} className="w-full">
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create Team
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
