import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { CalendarIcon } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { Plus, AlertCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTeamAccess } from "@/hooks/useTeamAccess";
import { useQuickMode } from "@/hooks/useQuickMode";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

interface Opponent {
  id: string;
  name: string;
}

interface GameManagementProps {
  opponents: Opponent[];
  onGameCreated?: () => void;
  onOpponentAdded?: () => void;
}

export function GameManagement({ opponents, onGameCreated, onOpponentAdded }: GameManagementProps) {
  const [selectedOpponent, setSelectedOpponent] = useState("");
  const [gameDate, setGameDate] = useState<Date>();
  const [location, setLocation] = useState("");
  const [gameType, setGameType] = useState<'league' | 'tournament' | 'playoff' | 'regular_season'>('league');
  const [showAddOpponent, setShowAddOpponent] = useState(false);
  const [newOpponentName, setNewOpponentName] = useState("");
  const [showStartScoringDialog, setShowStartScoringDialog] = useState(false);
  const [createdGameId, setCreatedGameId] = useState<string | null>(null);
  const { toast } = useToast();
  const navigate = useNavigate();
  const { team, loading: teamLoading } = useTeamAccess();
  const { quickMode, setQuickMode } = useQuickMode();
  const [selectedQuickMode, setSelectedQuickMode] = useState(quickMode);

  const handleAddOpponent = async () => {
    if (!newOpponentName.trim() || !team?.id) return;

    const { data, error } = await (supabase.from as any)("opponents")
      .insert({ 
        name: newOpponentName.trim(),
        team_id: team.id
      })
      .select()
      .single();

    if (error) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } else {
      toast({ title: "Success", description: "Opponent added" });
      setNewOpponentName("");
      setShowAddOpponent(false);
      setSelectedOpponent(data.id);
      onOpponentAdded?.();
    }
  };

  const handleCreateGame = async () => {
    if (!selectedOpponent || !gameDate || !team?.id) {
      toast({
        title: "Error",
        description: "Please select opponent and date",
        variant: "destructive",
      });
      return;
    }

    // Find opponent name
    const opponent = opponents.find(o => o.id === selectedOpponent);
    if (!opponent) return;

    // Create game
    const { data: game, error: gameError } = await (supabase.from as any)("games")
      .insert({
        team_id: team.id,
        opponent: opponent.name,
        date: gameDate ? format(gameDate, "yyyy-MM-dd") : null,
        location: location || null,
        game_type: gameType,
      })
      .select()
      .single();

    if (gameError) {
      toast({
        title: "Error",
        description: gameError.message,
        variant: "destructive",
      });
      return;
    }

    // Create 4 periods for the game
    const periods = [1, 2, 3, 4].map(num => ({
      game_id: game.id,
      period_number: num,
    }));

    const { error: periodsError } = await (supabase.from as any)("periods")
      .insert(periods);

    if (periodsError) {
      toast({
        title: "Error",
        description: "Failed to create periods",
        variant: "destructive",
      });
      return;
    }

    toast({ title: "Success", description: "Game created with 4 periods" });
    setCreatedGameId(game.id);
    setSelectedQuickMode(quickMode);
    setShowStartScoringDialog(true);
    onGameCreated?.();
  };

  const handleStartScoring = () => {
    setQuickMode(selectedQuickMode);
    if (createdGameId) {
      localStorage.setItem("selectedGameId", createdGameId);
      navigate("/app");
    }
  };

  const handleLater = () => {
    setQuickMode(selectedQuickMode);
    setShowStartScoringDialog(false);
    setCreatedGameId(null);
    setSelectedOpponent("");
    setGameDate(undefined);
    setLocation("");
    setGameType('league');
  };

  const hasOpponents = opponents.length > 0;

  return (
    <>
      <div className="space-y-3 mt-3">
        <Select 
          value={selectedOpponent} 
          onValueChange={(value) => {
            if (value === "ADD_NEW") {
              setShowAddOpponent(true);
            } else {
              setSelectedOpponent(value);
            }
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="Select opponent" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ADD_NEW" className="text-primary font-medium">
              <div className="flex items-center gap-2">
                <Plus className="h-4 w-4" />
                Add New Opponent
              </div>
            </SelectItem>
            {opponents.map((opp) => (
              <SelectItem key={opp.id} value={opp.id}>
                {opp.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

      <Select 
        value={gameType} 
        onValueChange={(value: 'league' | 'tournament' | 'playoff' | 'regular_season') => setGameType(value)}
        disabled={!hasOpponents}
      >
        <SelectTrigger>
          <SelectValue placeholder="Select game type" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="league">League/Conference</SelectItem>
          <SelectItem value="regular_season">Regular Season</SelectItem>
          <SelectItem value="tournament">Tournament</SelectItem>
          <SelectItem value="playoff">Playoff</SelectItem>
        </SelectContent>
      </Select>

      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            disabled={!hasOpponents}
            className={cn(
              "w-full justify-start text-left font-normal",
              !gameDate && "text-muted-foreground"
            )}
          >
            <CalendarIcon className="mr-2 h-4 w-4" />
            {gameDate ? format(gameDate, "MM/dd/yyyy") : <span>mm/dd/yyyy</span>}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={gameDate}
            onSelect={setGameDate}
            initialFocus
            className="pointer-events-auto"
          />
        </PopoverContent>
      </Popover>

      <Input
        placeholder="Location (optional)"
        value={location}
        onChange={(e) => setLocation(e.target.value)}
        disabled={!hasOpponents}
      />

      <Button 
        onClick={handleCreateGame} 
        className="w-full"
        disabled={!selectedOpponent || teamLoading || !team}
      >
        <Plus className="h-4 w-4 mr-2" />
        Create Game
      </Button>
      </div>

      {/* Add Opponent Dialog */}
      <Dialog open={showAddOpponent} onOpenChange={setShowAddOpponent}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add New Opponent</DialogTitle>
            <DialogDescription>
              Enter the name of the new opponent team
            </DialogDescription>
          </DialogHeader>
          <Input
            placeholder="Opponent name"
            value={newOpponentName}
            onChange={(e) => setNewOpponentName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAddOpponent()}
            autoFocus
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddOpponent(false)}>
              Cancel
            </Button>
            <Button onClick={handleAddOpponent} disabled={!newOpponentName.trim()}>
              Add Opponent
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Start Scoring Dialog */}
      <AlertDialog open={showStartScoringDialog} onOpenChange={setShowStartScoringDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Start Scoring?</AlertDialogTitle>
            <AlertDialogDescription>
              Would you like to start scoring this game now, or add it to your schedule for later?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ToggleGroup
            type="single"
            aria-label="Scoring mode"
            value={selectedQuickMode ? "quick" : "detailed"}
            onValueChange={(value) => {
              if (value) setSelectedQuickMode(value === "quick");
            }}
            className="grid grid-cols-2 items-stretch gap-1 rounded-xl border border-border bg-muted p-1"
          >
            <ToggleGroupItem
              value="quick"
              aria-label="Quick Mode"
              className="h-auto min-h-[112px] flex-col items-start justify-start gap-2 rounded-lg px-3 py-3 text-left data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            >
              <span className="text-sm font-semibold">Quick Mode</span>
              <span className="text-xs font-normal leading-relaxed">1-tap scoring + clock time on goals, exclusions, and penalties</span>
            </ToggleGroupItem>
            <ToggleGroupItem
              value="detailed"
              aria-label="Detailed Mode"
              className="h-auto min-h-[112px] flex-col items-start justify-start gap-2 rounded-lg px-3 py-3 text-left data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            >
              <span className="text-sm font-semibold">Detailed Mode</span>
              <span className="text-xs font-normal leading-relaxed">Full shot detail, phase, and assists</span>
            </ToggleGroupItem>
          </ToggleGroup>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleLater}>Later</AlertDialogCancel>
            <AlertDialogAction onClick={handleStartScoring}>Start Scoring Now</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}