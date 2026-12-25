import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

interface CreateTeamDialogProps {
  open: boolean;
}

export function CreateTeamDialog({ open }: CreateTeamDialogProps) {
  const [teamName, setTeamName] = useState("");
  const [level, setLevel] = useState("");
  const [season, setSeason] = useState("");
  const [loading, setLoading] = useState(false);
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate("/app/auth");
  };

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

    // Check if user already has a team
    const { data: existingRoles } = await supabase
      .from("user_roles")
      .select("id")
      .eq("user_id", user.id);

    if (existingRoles && existingRoles.length > 0) {
      toast.error("You already have a team. Multiple teams coming soon!");
      return;
    }

    setLoading(true);

    try {
      // Create team and assign owner role atomically
      const { data: newTeam, error: createError } = await supabase
        .rpc('create_team_with_owner', {
          team_name: teamName,
          team_level: level,
          team_season: season,
          owner_id: user.id
        });

      if (createError) throw createError;

      toast.success("Team created successfully!");
      window.location.href = "/";
    } catch (error: any) {
      console.error("Error creating team:", error);
      toast.error(error.message || "Failed to create team");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent className="sm:max-w-md" hideClose onEscapeKeyDown={(e) => e.preventDefault()} onPointerDownOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Create Your Team</DialogTitle>
          <DialogDescription>
            Set up your water polo team to start tracking stats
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
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="level">Level</Label>
            <Select value={level} onValueChange={setLevel} required>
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
            />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Creating..." : "Create Team"}
          </Button>
          <Button 
            type="button" 
            variant="outline" 
            className="w-full" 
            onClick={handleSignOut}
            disabled={loading}
          >
            Sign Out
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
