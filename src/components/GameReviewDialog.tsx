import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Trophy, Trash2, Pencil } from "lucide-react";
import { DbStatEventWithPlayer, DbPeriodScore } from "@/types/database";
import { useToast } from "@/hooks/use-toast";
import { isGoalStat } from "@/lib/eventLinks";
import { removeLinkedAssist } from "@/lib/removeLinkedAssist";
import { GoalsByPhaseCard } from "./GoalsByPhaseCard";
import { useShowGoalsByPhase } from "@/hooks/useShowGoalsByPhase";

interface GameReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  gameId: string;
  opponent: string;
  onComplete: () => void;
}

interface PlayerGameStats {
  player_id: string;
  jersey_number: string;
  first_name: string;
  last_name: string;
  goals: number;
  assists: number;
  shots: number;
  saves: number;
}

interface CumulativePeriodScore {
  id: string;
  period_id: string;
  game_id: string;
  period_number: number;
  team_score: number;
  opponent_score: number;
  goals_in_quarter_team: number;
  goals_in_quarter_opp: number;
}

export function GameReviewDialog({ open, onOpenChange, gameId, opponent, onComplete }: GameReviewDialogProps) {
  const [playerStats, setPlayerStats] = useState<PlayerGameStats[]>([]);
  const [periodScores, setPeriodScores] = useState<CumulativePeriodScore[]>([]);
  const [statEvents, setStatEvents] = useState<DbStatEventWithPlayer[]>([]);
  const [timeoutStats, setTimeoutStats] = useState<{ teamFull: number; teamThirty: number; oppFull: number; oppThirty: number }>({
    teamFull: 0,
    teamThirty: 0,
    oppFull: 0,
    oppThirty: 0
  });
  const [loading, setLoading] = useState(false);
  const [deleteEventId, setDeleteEventId] = useState<string | null>(null);
  const { toast } = useToast();
  const { showGoalsByPhase } = useShowGoalsByPhase();

  useEffect(() => {
    if (open && gameId) {
      loadGameData();
    }
  }, [open, gameId]);

  const loadGameData = async () => {
    setLoading(true);

    // Load player stats
    const { data: statsData } = await supabase
      .from("stat_events")
      .select(`
        stat_type,
        player_id,
        players!inner (
          jersey_number,
          first_name,
          last_name
        )
      `)
      .eq("game_id", gameId);

    if (statsData) {
      const statsMap = new Map<string, PlayerGameStats>();
      
      statsData.forEach((event: any) => {
        const playerId = event.player_id;
        if (!statsMap.has(playerId)) {
          statsMap.set(playerId, {
            player_id: playerId,
            jersey_number: event.players.jersey_number,
            first_name: event.players.first_name,
            last_name: event.players.last_name,
            goals: 0,
            assists: 0,
            shots: 0,
            saves: 0,
          });
        }

        const stats = statsMap.get(playerId)!;
        // Count all types of goals scored by the player
        if (event.stat_type === "goal" || 
            event.stat_type === "ejection_shot_made" || 
            event.stat_type === "five_meter_taken_made" ||
            event.stat_type === "direct_shot_made") {
          stats.goals++;
        }
        if (event.stat_type === "assist") stats.assists++;
        // Count all shot attempts (made and missed)
        if (
          event.stat_type === "shot_on_goal" || 
          event.stat_type === "shot_miss" ||
          event.stat_type === "goal" ||
          event.stat_type === "ejection_shot_made" ||
          event.stat_type === "ejection_shot_miss" ||
          event.stat_type === "direct_shot_made" ||
          event.stat_type === "direct_shot_miss" ||
          event.stat_type === "five_meter_taken_made" ||
          event.stat_type === "five_meter_taken_miss"
        ) {
          stats.shots++;
        }
        if (event.stat_type === "save" || event.stat_type === "five_meter_save" || event.stat_type === "five_on_six_save") stats.saves++;
      });

      setPlayerStats(Array.from(statsMap.values()).sort((a, b) => b.goals - a.goals));
    }

    // Load period scores from calculated view
    const { data: scoresData } = await supabase
      .from("vw_period_scores_calculated")
      .select("*")
      .eq("game_id", gameId)
      .order("period_number", { ascending: true });

    if (scoresData) {
      // View now returns cumulative scores, calculate per-period deltas
      const cumulativeScores = scoresData.map((score: any, index: number) => {
        const prevScore = index > 0 ? scoresData[index - 1] : null;
        const teamCumulative = score.team_score; // Already cumulative
        const oppCumulative = score.opponent_score; // Already cumulative
        const goalsInQuarterTeam = prevScore ? teamCumulative - prevScore.team_score : teamCumulative;
        const goalsInQuarterOpp = prevScore ? oppCumulative - prevScore.opponent_score : oppCumulative;
        
        return {
          id: score.period_id,
          period_id: score.period_id,
          game_id: score.game_id,
          period_number: score.period_number,
          team_score: teamCumulative,
          opponent_score: oppCumulative,
          goals_in_quarter_team: goalsInQuarterTeam,
          goals_in_quarter_opp: goalsInQuarterOpp,
        };
      });
      
      setPeriodScores(cumulativeScores);
    }

    // Load only time-tracked stat events
    const { data: eventsData } = await supabase
      .from("stat_events")
      .select(`
        *,
        players!inner (
          jersey_number,
          last_name
        ),
        periods!inner (
          period_number
        )
      `)
      .eq("game_id", gameId)
      .in("stat_type", [
        "goal", "ejection_shot_made", "five_meter_taken_made",
        "earned_exclusion", "earned_five_meter",
        "five_meter_against", "major_foul_against", "goalie_ex_five_meter",
        "goal_against", "five_meter_goal_against", "five_on_six_goal_against",
        "double_exclusion", "misconduct", "brutality"
      ])
      .gt("game_clock_seconds", 0)
      .order("periods(period_number)", { ascending: false })
      .order("game_clock_seconds", { ascending: true })
      .limit(50);

    if (eventsData) {
      setStatEvents(eventsData as DbStatEventWithPlayer[]);
    }

    // Load timeout stats
    const { data: timeoutsData } = await supabase
      .from("timeouts")
      .select("team_type, timeout_type")
      .eq("game_id", gameId);

    if (timeoutsData) {
      const teamFull = timeoutsData.filter(t => t.team_type === 'team' && t.timeout_type === 'full').length;
      const teamThirty = timeoutsData.filter(t => t.team_type === 'team' && t.timeout_type === 'thirty_second').length;
      const oppFull = timeoutsData.filter(t => t.team_type === 'opponent' && t.timeout_type === 'full').length;
      const oppThirty = timeoutsData.filter(t => t.team_type === 'opponent' && t.timeout_type === 'thirty_second').length;
      
      setTimeoutStats({ teamFull, teamThirty, oppFull, oppThirty });
    }

    setLoading(false);
  };

  const formatGameClock = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const formatStatLabel = (statType: string) => {
    const labels: Record<string, string> = {
      goal: "Goal",
      ejection_shot_made: "6v5 Goal",
      five_meter_taken_made: "5M Goal",
      earned_exclusion: "Exclusion Drawn",
      earned_five_meter: "5M Drawn",
      five_meter_against: "5M Against",
      major_foul_against: "Exclusion",
      goalie_ex_five_meter: "Ex/5M",
      goal_against: "Goal Against",
      five_meter_goal_against: "5M Goal Against",
      five_on_six_goal_against: "5v6 Goal Against",
      double_exclusion: "Double Exclusion",
      misconduct: "Misconduct",
      brutality: "Brutality",
    };
    return labels[statType] || statType.replace(/_/g, " ");
  };

  const handleDeleteEvent = async () => {
    if (!deleteEventId) return;

    const deletedEvent = statEvents.find((e) => e.id === deleteEventId);

    const { error } = await supabase
      .from("stat_events")
      .delete()
      .eq("id", deleteEventId);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to delete event",
        variant: "destructive",
      });
    } else {
      // Deleting a goal also removes its assist
      if (deletedEvent && isGoalStat(deletedEvent.stat_type)) {
        await removeLinkedAssist(
          gameId,
          {
            source: "synced",
            id: deletedEvent.id,
            player_id: deletedEvent.player_id,
            period_id: deletedEvent.period_id,
            game_clock_seconds: deletedEvent.game_clock_seconds,
            created_at: deletedEvent.created_at,
          },
          { online: true }
        );
      }
      toast({
        title: "Success",
        description: "Event deleted successfully",
      });
      setDeleteEventId(null);
      loadGameData(); // Reload all data to reflect changes
    }
  };

  const handleComplete = async () => {
    // Drop any trailing overtime periods that were started by mistake and
    // never had a single event recorded in them
    const { data: gamePeriods } = await supabase
      .from("periods")
      .select("id, period_number")
      .eq("game_id", gameId)
      .gt("period_number", 4)
      .order("period_number", { ascending: false });

    if (gamePeriods && gamePeriods.length > 0) {
      for (const period of gamePeriods) {
        const { count } = await supabase
          .from("stat_events")
          .select("id", { count: "exact", head: true })
          .eq("period_id", period.id);

        if (count && count > 0) break; // stop at the last period with events
        await supabase.from("periods").delete().eq("id", period.id);
      }
    }

    const { error } = await supabase
      .from("games")
      .update({ status: "completed" })
      .eq("id", gameId);

    if (!error) {
      onComplete();
      onOpenChange(false);
    }
  };

  // Get final score from the last period (highest period number)
  const finalScore = periodScores.length > 0 
    ? periodScores[periodScores.length - 1]
    : { team_score: 0, opponent_score: 0 };

  const topScorers = playerStats.slice(0, 3);
  const totalEvents = statEvents.length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-primary" />
            Complete Game vs {opponent}
          </DialogTitle>
          <DialogDescription>
            Review the game statistics before marking as complete. Completed games are read-only.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="summary" className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="summary">Summary</TabsTrigger>
            <TabsTrigger value="players">Player Stats</TabsTrigger>
            <TabsTrigger value="quarters">Quarters</TabsTrigger>
            <TabsTrigger value="events">Events</TabsTrigger>
          </TabsList>

          <TabsContent value="summary" className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 border rounded-lg">
                <div className="text-sm text-muted-foreground mb-1">Final Score</div>
                <div className="text-3xl font-bold">
                  {finalScore.team_score} - {finalScore.opponent_score}
                </div>
              </div>
              <div className="p-4 border rounded-lg">
                <div className="text-sm text-muted-foreground mb-1">Total Events</div>
                <div className="text-3xl font-bold">{totalEvents}</div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-sm font-semibold">Top Scorers</div>
              {topScorers.map((player, idx) => (
                <div key={player.player_id} className="flex items-center justify-between p-2 border rounded">
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">#{player.jersey_number}</Badge>
                    <span>{player.first_name} {player.last_name}</span>
                  </div>
                  <div className="font-semibold">{player.goals} goals</div>
                </div>
              ))}
              {topScorers.length === 0 && (
                <div className="text-sm text-muted-foreground">No goals recorded</div>
              )}
            </div>

            <div className="space-y-2">
              <div className="text-sm font-semibold">Timeouts Used</div>
              <div className="grid grid-cols-2 gap-2">
                <div className="p-3 border rounded">
                  <div className="text-xs text-muted-foreground mb-1">Team</div>
                  <div className="text-sm">
                    {timeoutStats.teamFull} Full, {timeoutStats.teamThirty} :30
                  </div>
                </div>
                <div className="p-3 border rounded">
                  <div className="text-xs text-muted-foreground mb-1">Opponent</div>
                  <div className="text-sm">
                    {timeoutStats.oppFull} Full, {timeoutStats.oppThirty} :30
                  </div>
                </div>
              </div>
            </div>

            {showGoalsByPhase && <GoalsByPhaseCard gameIds={[gameId]} />}
          </TabsContent>

          <TabsContent value="players">
            <div className="border rounded-lg overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>#</TableHead>
                    <TableHead>Player</TableHead>
                    <TableHead className="text-center">Goals</TableHead>
                    <TableHead className="text-center">Assists</TableHead>
                    <TableHead className="text-center">Shots</TableHead>
                    <TableHead className="text-center">Saves</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {playerStats.map((player) => (
                    <TableRow key={player.player_id}>
                      <TableCell>#{player.jersey_number}</TableCell>
                      <TableCell>{player.first_name} {player.last_name}</TableCell>
                      <TableCell className="text-center">{player.goals}</TableCell>
                      <TableCell className="text-center">{player.assists}</TableCell>
                      <TableCell className="text-center">{player.shots}</TableCell>
                      <TableCell className="text-center">{player.saves}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="quarters">
            <div className="border rounded-lg overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Quarter</TableHead>
                    <TableHead className="text-center">Cumulative Score</TableHead>
                    <TableHead className="text-center">Goals in Quarter</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {periodScores.map((score) => (
                    <TableRow key={score.id}>
                      <TableCell>
                        {score.period_number <= 4 
                          ? `Q${score.period_number}` 
                          : `OT${score.period_number - 4}`}
                      </TableCell>
                      <TableCell className="text-center">
                        {score.team_score}-{score.opponent_score}
                      </TableCell>
                      <TableCell className="text-center">
                        {score.goals_in_quarter_team}-{score.goals_in_quarter_opp}
                      </TableCell>
                    </TableRow>
                  ))}
                  {periodScores.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center text-muted-foreground">
                        No quarters played yet
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="events">
            <div className="border rounded-lg overflow-hidden max-h-[300px] overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Player</TableHead>
                    <TableHead>Stat Type</TableHead>
                    <TableHead>Quarter</TableHead>
                    <TableHead>Game Clock</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {statEvents.map((event) => (
                    <TableRow key={event.id}>
                      <TableCell>
                        #{event.players.jersey_number} {event.players.last_name}
                      </TableCell>
                      <TableCell>{formatStatLabel(event.stat_type)}</TableCell>
                      <TableCell>
                        {event.periods.period_number <= 4 
                          ? `Q${event.periods.period_number}` 
                          : `OT${event.periods.period_number - 4}`}
                      </TableCell>
                      <TableCell>{formatGameClock(event.game_clock_seconds)}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex gap-2 justify-end">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => setDeleteEventId(event.id)}
                            title="Delete event"
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {statEvents.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground">
                        No time-tracked events recorded
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter className="flex gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleComplete} disabled={loading} className="gap-2">
            <CheckCircle2 className="w-4 h-4" />
            Mark as Complete
          </Button>
        </DialogFooter>
      </DialogContent>

      <AlertDialog open={!!deleteEventId} onOpenChange={(open) => !open && setDeleteEventId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Event</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this stat event? This action cannot be undone and will update all player statistics.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteEvent} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
