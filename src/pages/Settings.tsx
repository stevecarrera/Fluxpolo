import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useTeamAccess } from "@/hooks/useTeamAccess";
import { TeamInviteDialog } from "@/components/TeamInviteDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Plus, Trash2, ChevronDown, Edit, LogOut, Users, Copy, RefreshCw, BookOpen } from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { GameManagement } from "@/components/GameManagement";
import { PlayerManagement } from "@/components/PlayerManagement";
import { EditOpponentDialog } from "@/components/EditOpponentDialog";
import { ReassignOpponentDialog } from "@/components/ReassignOpponentDialog";
import { clearAllCache } from "@/lib/offline";
import { parseLocalDate } from "@/lib/dateUtils";
import { Switch } from "@/components/ui/switch";
import { useShowGoalsByPhase } from "@/hooks/useShowGoalsByPhase";
import { useQuickMode } from "@/hooks/useQuickMode";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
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
import type { DbGame } from "@/types/database";

interface Opponent {
  id: string;
  name: string;
  gameCount?: number;
}

export default function Settings() {
  const { user, signOut } = useAuth();
  const { team, isOwner, teams, refetch: refetchTeam, switchTeam } = useTeamAccess();
  const [opponents, setOpponents] = useState<Opponent[]>([]);
  const [newOpponentName, setNewOpponentName] = useState("");
  const [games, setGames] = useState<DbGame[]>([]);
  const [deleteGameId, setDeleteGameId] = useState<string | null>(null);
  const [editOpponent, setEditOpponent] = useState<Opponent | null>(null);
  const [reassignOpponent, setReassignOpponent] = useState<Opponent | null>(null);
  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const [pendingInvitations, setPendingInvitations] = useState<any[]>([]);
  const [teamName, setTeamName] = useState("");
  const [teamLevel, setTeamLevel] = useState("");
  const [teamSeason, setTeamSeason] = useState("");
  const [isEditingTeam, setIsEditingTeam] = useState(false);
  const [showDeleteTeamDialog, setShowDeleteTeamDialog] = useState(false);
  const [newTeamName, setNewTeamName] = useState("");
  const [newTeamLevel, setNewTeamLevel] = useState("");
  const [newTeamSeason, setNewTeamSeason] = useState("");
  const [creatingTeam, setCreatingTeam] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const { showGoalsByPhase, setShowGoalsByPhase } = useShowGoalsByPhase();
  const { quickMode, setQuickMode } = useQuickMode();
  
  const handleRestartOnboarding = () => {
    localStorage.removeItem('fluxpolo_onboarding');
    toast({
      title: "Onboarding Reset",
      description: "Starting the welcome tour...",
    });
    navigate('/app');
  };

  useEffect(() => {
    loadOpponents();
    loadGames();
    if (team) {
      loadTeamMembers();
      loadPendingInvitations();
      setTeamName(team.name);
      setTeamLevel(team.level);
      setTeamSeason(team.season);
    }
  }, [team]);

  useEffect(() => {
    // Auto-scroll to game management if hash is present
    if (location.hash === "#game-management") {
      setTimeout(() => {
        document.getElementById("game-management")?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    }
  }, [location]);

  useEffect(() => {
    // Validate session when page loads
    const validateSession = async () => {
      const { data: { session }, error } = await supabase.auth.getSession();
      
      if (error || !session) {
        console.log('[Settings] Session invalid, redirecting to auth');
        navigate("/app/auth", { replace: true });
      }
    };
    
    validateSession();
  }, [navigate]);

  const loadTeamMembers = async () => {
    if (!team) return;

    const { data: roles } = await supabase
      .from("user_roles")
      .select("id, role, user_id")
      .eq("team_id", team.id);

    if (!roles) return;

    // Look up emails from accepted invitations for non-current users
    const { data: acceptedInvites } = await supabase
      .from("team_invitations")
      .select("email")
      .eq("team_id", team.id)
      .eq("status", "accepted");

    const membersWithEmail = roles.map((r: any) => {
      let email = "Unknown";
      if (r.user_id === user?.id) {
        email = user.email || "Unknown";
      } else if (acceptedInvites) {
        const match = acceptedInvites.find((inv: any) => inv.email);
        if (match) email = match.email;
      }
      return { ...r, resolvedEmail: email };
    });

    setTeamMembers(membersWithEmail);
  };

  const loadPendingInvitations = async () => {
    if (!team || !isOwner) return;

    const { data } = await supabase
      .from("team_invitations")
      .select("*")
      .eq("team_id", team.id)
      .order("created_at", { ascending: false });

    if (data) {
      setPendingInvitations(data);
    }
  };

  const handleCopyInvitationLink = (invitation: any) => {
    const link = `${window.location.origin}/app/accept-invite/${invitation.id}`;
    navigator.clipboard.writeText(link);
    toast({
      title: "Link Copied",
      description: "Share this link with your collaborator",
    });
  };

  const handleCancelInvitation = async (invitationId: string) => {
    const { error } = await supabase
      .from("team_invitations")
      .delete()
      .eq("id", invitationId);

    if (error) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } else {
      toast({
        title: "Success",
        description: "Invitation cancelled",
      });
      loadPendingInvitations();
    }
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user) {
      toast({
        title: "Error",
        description: "You must be logged in",
        variant: "destructive",
      });
      return;
    }

    if (!newTeamName || !newTeamLevel || !newTeamSeason) {
      toast({
        title: "Error",
        description: "Please fill in all fields",
        variant: "destructive",
      });
      return;
    }

    setCreatingTeam(true);

    try {
      // Create team and assign owner role atomically
      const { data: newTeam, error: createError } = await supabase
        .rpc('create_team_with_owner', {
          team_name: newTeamName,
          team_level: newTeamLevel,
          team_season: newTeamSeason,
          owner_id: user.id
        });

      if (createError) throw createError;

      toast({
        title: "Success",
        description: "Team created successfully!",
      });

      // Persist the new team as the active team, then reload so every
      // team-scoped query re-fetches against it cleanly.
      const newTeamId = (newTeam as any)?.id;
      if (user && newTeamId) {
        try {
          localStorage.setItem(`fluxpolo_active_team_id:${user.id}`, newTeamId);
        } catch {
          // Ignore storage errors and continue with the team creation flow.
        }
      }
      setNewTeamName("");
      setNewTeamLevel("");
      setNewTeamSeason("");
      window.location.href = "/app";
      return;
    } catch (error: any) {
      console.error("Error creating team:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to create team",
        variant: "destructive",
      });
    } finally {
      setCreatingTeam(false);
    }
  };

  const handleUpdateTeam = async () => {
    if (!team || !isOwner) {
      toast({
        title: "Error",
        description: "Only team owners can update team information",
        variant: "destructive",
      });
      return;
    }

    const { error } = await supabase
      .from("teams")
      .update({
        name: teamName,
        level: teamLevel,
        season: teamSeason,
      })
      .eq("id", team.id);

    if (error) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } else {
      toast({
        title: "Success",
        description: "Team information updated",
      });
      setIsEditingTeam(false);
      refetchTeam();
    }
  };

  const handleSignOut = async () => {
    const { error } = await signOut();
    
    // Always redirect to auth, even if there was an error
    navigate("/app/auth");
    
    // Only show error toast if it's a real error
    if (error) {
      toast({
        title: "Signed out with warning",
        description: error.message,
        variant: "default",
      });
    }
  };

  const loadOpponents = async () => {
    if (!team) return;
    
    const { data } = await (supabase.from as any)("opponents")
      .select("*")
      .eq("team_id", team.id)
      .order("name");
    
    if (data) {
      // Count games for each opponent
      const opponentsWithCounts = await Promise.all(
        data.map(async (opponent: Opponent) => {
          const { count } = await (supabase.from as any)("games")
            .select("*", { count: "exact", head: true })
            .eq("opponent", opponent.name);
          return { ...opponent, gameCount: count || 0 };
        })
      );
      setOpponents(opponentsWithCounts);
    }
  };

  const handleAddOpponent = async () => {
    if (!newOpponentName.trim() || !team) return;

    const { error } = await (supabase.from as any)("opponents")
      .insert({ 
        name: newOpponentName.trim(),
        team_id: team.id
      });

    if (error) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } else {
      toast({ title: "Success", description: "Opponent added" });
      setNewOpponentName("");
      loadOpponents();
    }
  };

  const loadGames = async () => {
    if (!team) return;
    
    const { data } = await (supabase.from as any)("games")
      .select("*")
      .eq("team_id", team.id)
      .order("date", { ascending: false });
    if (data) setGames(data);
  };

  const handleEditOpponent = async (id: string, newName: string) => {
    const opponent = opponents.find((o) => o.id === id);
    if (!opponent) return;

    // Update opponent name in opponents table
    const { error: opponentError } = await (supabase.from as any)("opponents")
      .update({ name: newName })
      .eq("id", id);

    if (opponentError) {
      toast({
        title: "Error",
        description: "Failed to update opponent",
        variant: "destructive",
      });
      return;
    }

    // Update all games with this opponent
    const { error: gamesError } = await (supabase.from as any)("games")
      .update({ opponent: newName })
      .eq("opponent", opponent.name);

    if (gamesError) {
      toast({
        title: "Warning",
        description: "Opponent name updated but some games may not have been updated",
        variant: "destructive",
      });
    } else {
      toast({ 
        title: "Success", 
        description: `Opponent updated${opponent.gameCount ? ` and ${opponent.gameCount} game(s) updated` : ''}` 
      });
    }

    loadOpponents();
    loadGames();
  };

  const handleReassignAndDelete = async (oldOpponentId: string, newOpponentName: string) => {
    const opponent = opponents.find((o) => o.id === oldOpponentId);
    if (!opponent) return;

    // Reassign all games to the new opponent
    const { error: reassignError } = await (supabase.from as any)("games")
      .update({ opponent: newOpponentName })
      .eq("opponent", opponent.name);

    if (reassignError) {
      toast({
        title: "Error",
        description: "Failed to reassign games",
        variant: "destructive",
      });
      return;
    }

    // Delete the opponent
    const { error: deleteError } = await (supabase.from as any)("opponents")
      .delete()
      .eq("id", oldOpponentId);

    if (deleteError) {
      toast({
        title: "Error",
        description: "Failed to delete opponent",
        variant: "destructive",
      });
      return;
    }

    toast({ 
      title: "Success", 
      description: `${opponent.gameCount} game(s) reassigned to ${newOpponentName} and opponent deleted` 
    });
    
    loadOpponents();
    loadGames();
  };

  const handleDeleteOpponent = async (id: string) => {
    const { error } = await (supabase.from as any)("opponents")
      .delete()
      .eq("id", id);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to delete opponent",
        variant: "destructive",
      });
    } else {
      toast({ title: "Success", description: "Opponent deleted" });
      loadOpponents();
    }
  };

  const handleDeleteGame = async () => {
    if (!deleteGameId) return;

    // Delete all related data in order
    // 1. Delete stat_events
    const { error: statsError } = await (supabase.from as any)("stat_events")
      .delete()
      .eq("game_id", deleteGameId);

    if (statsError) {
      toast({
        title: "Error",
        description: "Failed to delete game stats",
        variant: "destructive",
      });
      return;
    }

    // 2. Delete period_scores
    const { error: scoresError } = await (supabase.from as any)("period_scores")
      .delete()
      .eq("game_id", deleteGameId);

    if (scoresError) {
      toast({
        title: "Error",
        description: "Failed to delete period scores",
        variant: "destructive",
      });
      return;
    }

    // 3. Delete periods
    const { error: periodsError } = await (supabase.from as any)("periods")
      .delete()
      .eq("game_id", deleteGameId);

    if (periodsError) {
      toast({
        title: "Error",
        description: "Failed to delete periods",
        variant: "destructive",
      });
      return;
    }

    // 4. Finally delete the game itself
    const { error: gameError } = await (supabase.from as any)("games")
      .delete()
      .eq("id", deleteGameId);

    if (gameError) {
      toast({
        title: "Error",
        description: "Failed to delete game",
        variant: "destructive",
      });
      return;
    }

    toast({
      title: "Success",
      description: "Game and all related data deleted",
    });
    
    setDeleteGameId(null);
    loadGames();
  };

  const handleDeleteTeam = async () => {
    if (!team || !isOwner) {
      toast({
        title: "Error",
        description: "Only team owners can delete teams",
        variant: "destructive",
      });
      return;
    }

    try {
      // Delete in order: stat_events, timeouts, period_scores, periods, games, players, team_invitations, user_roles, team
      
      // 1. Delete stat_events for all games
      const { error: statsError } = await supabase
        .from("stat_events")
        .delete()
        .in("game_id", games.map(g => g.id));

      if (statsError) throw statsError;

      // 2. Delete timeouts for all games
      const { error: timeoutsError } = await supabase
        .from("timeouts")
        .delete()
        .in("game_id", games.map(g => g.id));

      if (timeoutsError) throw timeoutsError;

      // 3. Delete period_scores for all games
      const { error: scoresError } = await supabase
        .from("period_scores")
        .delete()
        .in("game_id", games.map(g => g.id));

      if (scoresError) throw scoresError;

      // 4. Delete periods for all games
      const { error: periodsError } = await supabase
        .from("periods")
        .delete()
        .in("game_id", games.map(g => g.id));

      if (periodsError) throw periodsError;

      // 5. Delete all games
      const { error: gamesError } = await supabase
        .from("games")
        .delete()
        .eq("team_id", team.id);

      if (gamesError) throw gamesError;

      // 6. Delete all players
      const { error: playersError } = await supabase
        .from("players")
        .delete()
        .eq("team_id", team.id);

      if (playersError) throw playersError;

      // 7. Delete team invitations
      const { error: invitesError } = await supabase
        .from("team_invitations")
        .delete()
        .eq("team_id", team.id);

      if (invitesError) throw invitesError;

      // 8. Delete user_roles (this will remove team access for all members)
      const { error: rolesError } = await supabase
        .from("user_roles")
        .delete()
        .eq("team_id", team.id);

      if (rolesError) throw rolesError;

      // 9. Finally, delete the team
      const { error: teamError } = await supabase
        .from("teams")
        .delete()
        .eq("id", team.id);

      if (teamError) throw teamError;

      // Clear all cached data for the deleted team
      if (user?.id) {
        await clearAllCache(user.id);
      }

      // Determine next active team (any other team the user still belongs to)
      const remaining = teams.filter((t) => t.id !== team.id);

      toast({
        title: "Team Deleted",
        description: remaining.length
          ? "Switched to your other team."
          : "Your team and all associated data have been permanently deleted",
      });

      if (remaining.length > 0) {
        // Switch to another team the user still belongs to
        await switchTeam(remaining[0].id);
        await refetchTeam();
        navigate("/app");
      } else {
        // No teams left: clear active team id and reset onboarding
        if (user?.id) {
          localStorage.removeItem(`fluxpolo_active_team_id:${user.id}`);
        }
        localStorage.removeItem('fluxpolo_onboarding');
        navigate("/app");
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to delete team",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="bg-card border-b p-4 flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate("/app")}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h1 className="text-xl font-bold">Settings</h1>
      </div>

      <div className="p-4 space-y-6">
        {/* Account Section */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Account
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Email</Label>
              <p className="text-sm text-muted-foreground mt-1">{user?.email}</p>
            </div>
            <Button variant="outline" onClick={handleSignOut} className="w-full">
              <LogOut className="h-4 w-4 mr-2" />
              Sign Out
            </Button>
          </CardContent>
        </Card>

        {/* Display Section */}
        <Card>
          <CardHeader>
            <CardTitle>Display</CardTitle>
            <CardDescription>Choose which stat sections you see</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label htmlFor="show-goals-by-phase">Goals by Phase breakdown</Label>
                <p className="text-sm text-muted-foreground mt-1">
                  Show the Attack / Counter / 6v5 / 5-Meter / Center breakdown on stats pages and PDF exports
                </p>
              </div>
              <Switch
                id="show-goals-by-phase"
                checked={showGoalsByPhase}
                onCheckedChange={setShowGoalsByPhase}
              />
            </div>
            <div className="flex items-center justify-between gap-4 mt-6 pt-6 border-t">
              <div>
                <Label htmlFor="quick-mode">Quick Mode</Label>
                <p className="text-sm text-muted-foreground mt-1">
                  Quick Mode keeps only the game clock prompt for goals, exclusions and penalties, and logs every other stat in one tap.
                </p>
              </div>
              <Switch
                id="quick-mode"
                checked={quickMode}
                onCheckedChange={setQuickMode}
              />
            </div>
          </CardContent>
        </Card>

        {/* Create Team Section */}
        <Card id="create-team" className={!team ? "border-primary/50 bg-primary/5" : undefined}>
          <CardHeader>
            <CardTitle>{team ? "Add Another Team" : "Create Your Team"}</CardTitle>
            <CardDescription>
              {team
                ? "Coach multiple teams? Create another team and switch between them from the top bar."
                : "Set up your water polo team to start tracking stats"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Collapsible defaultOpen={!team || location.hash === "#create-team"}>
              {team && (
                <CollapsibleTrigger asChild>
                  <Button variant="outline" size="sm" className="mb-4">
                    <Plus className="h-4 w-4 mr-2" />
                    New team
                  </Button>
                </CollapsibleTrigger>
              )}
              <CollapsibleContent>
                <form onSubmit={handleCreateTeam} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="newTeamName">Team Name</Label>
                  <Input
                    id="newTeamName"
                    placeholder="e.g., Blue Waves"
                    value={newTeamName}
                    onChange={(e) => setNewTeamName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="newTeamLevel">Level</Label>
                  <Select value={newTeamLevel} onValueChange={setNewTeamLevel} required>
                    <SelectTrigger id="newTeamLevel">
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
                  <Label htmlFor="newTeamSeason">Season</Label>
                  <Input
                    id="newTeamSeason"
                    placeholder="e.g., 2024-25"
                    value={newTeamSeason}
                    onChange={(e) => setNewTeamSeason(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={creatingTeam}>
                  {creatingTeam ? "Creating..." : "Create Team"}
                </Button>
                </form>
              </CollapsibleContent>
            </Collapsible>
          </CardContent>
        </Card>

        {/* Team Information - Only show if user has a team */}
        {team && (
          <>
            <Card>
              <CardHeader>
                <CardTitle>Help & Onboarding</CardTitle>
                <CardDescription>
                  Learn how to use FluxPolo or restart the welcome tour
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-3">
                <Button onClick={() => navigate("/guide")} variant="outline">
                  <BookOpen className="h-4 w-4 mr-2" />
                  User Guide
                </Button>
                <Button onClick={handleRestartOnboarding} variant="outline">
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Restart Onboarding
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Team Information</CardTitle>
                <CardDescription>
                  {isOwner ? "Manage your team details" : "View team details"}
                </CardDescription>
              </CardHeader>
          <CardContent className="space-y-4">
            {isEditingTeam && isOwner ? (
              <>
                <div className="space-y-2">
                  <Label htmlFor="teamName">Team Name</Label>
                  <Input
                    id="teamName"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="teamLevel">Level</Label>
                  <Input
                    id="teamLevel"
                    value={teamLevel}
                    onChange={(e) => setTeamLevel(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="teamSeason">Season</Label>
                  <Input
                    id="teamSeason"
                    value={teamSeason}
                    onChange={(e) => setTeamSeason(e.target.value)}
                  />
                </div>
                <div className="flex gap-2">
                  <Button onClick={handleUpdateTeam}>Save Changes</Button>
                  <Button variant="outline" onClick={() => setIsEditingTeam(false)}>
                    Cancel
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div>
                  <Label>Team Name</Label>
                  <p className="text-sm text-muted-foreground mt-1">{team?.name}</p>
                </div>
                <div>
                  <Label>Level</Label>
                  <p className="text-sm text-muted-foreground mt-1">{team?.level}</p>
                </div>
                <div>
                  <Label>Season</Label>
                  <p className="text-sm text-muted-foreground mt-1">{team?.season}</p>
                </div>
                {isOwner && (
                  <Button variant="outline" onClick={() => setIsEditingTeam(true)}>
                    <Edit className="h-4 w-4 mr-2" />
                    Edit Team
                  </Button>
                )}
              </>
            )}
            </CardContent>
          </Card>
          </>
        )}

        {/* Game Management - Most Frequently Used */}
        {team && (
          <>
            <div id="game-management" className="scroll-mt-20">
              <Card className="border-primary/30 bg-card">
                <div className="p-4 space-y-2">
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold">📅 Game Management</h2>
                  </div>
                  <p className="text-sm text-muted-foreground">Create a new game to start tracking stats</p>
                  <GameManagement opponents={opponents} onGameCreated={() => { loadOpponents(); loadGames(); }} onOpponentAdded={loadOpponents} />
                </div>
              </Card>
            </div>

            {/* Player Management */}
            <div id="player-management">
          <h2 className="text-lg font-semibold mb-3">👥 Player Management</h2>
          <PlayerManagement teamId={team?.id || null} />
        </div>

        {/* Team Members */}
        <Card>
          <CardHeader>
            <CardTitle>Team Members</CardTitle>
            <CardDescription>
              {isOwner ? "Manage your team members and send invitations" : "View team members"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              {teamMembers.map((member: any) => (
                <div key={member.id} className="flex items-center justify-between p-2 rounded border">
                  <div>
                    <p className="font-medium">{member.resolvedEmail}</p>
                    <p className="text-xs text-muted-foreground capitalize">{member.role}</p>
                  </div>
                </div>
              ))}
            </div>
            {isOwner && <TeamInviteDialog />}
          </CardContent>
        </Card>

        {/* Pending Invitations - Only for Owners */}
        {isOwner && pendingInvitations.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Pending Invitations</CardTitle>
              <CardDescription>
                Invitations that haven't been accepted yet
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {pendingInvitations.map((invitation) => {
                const createdDate = new Date(invitation.created_at).toLocaleDateString();
                const expiresDate = invitation.expires_at
                  ? new Date(invitation.expires_at).toLocaleDateString()
                  : "Never";
                const isExpired = invitation.expires_at
                  ? new Date(invitation.expires_at) < new Date()
                  : false;

                return (
                  <div
                    key={invitation.id}
                    className="flex items-center justify-between p-3 rounded border"
                  >
                    <div className="flex-1">
                      <p className="font-medium">{invitation.email}</p>
                      <div className="flex flex-wrap gap-2 mt-1 text-xs text-muted-foreground">
                        <span>Sent: {createdDate}</span>
                        <span>•</span>
                        <span>Expires: {expiresDate}</span>
                        <span>•</span>
                        <span
                          className={`capitalize font-medium ${
                            invitation.status === "accepted"
                              ? "text-green-600"
                              : invitation.status === "declined"
                              ? "text-red-600"
                              : isExpired
                              ? "text-orange-600"
                              : "text-yellow-600"
                          }`}
                        >
                          {isExpired && invitation.status === "pending"
                            ? "Expired"
                            : invitation.status}
                        </span>
                      </div>
                    </div>
                    {invitation.status === "pending" && !isExpired && (
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleCopyInvitationLink(invitation)}
                          title="Copy invitation link"
                        >
                          <Copy className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleCancelInvitation(invitation.id)}
                          title="Cancel invitation"
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    )}
                    {(invitation.status !== "pending" || isExpired) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleCancelInvitation(invitation.id)}
                        title="Remove from list"
                      >
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}

        {/* Opponents Section - Collapsible */}
        <Collapsible defaultOpen={false}>
          <Card className="border-muted">
            <CollapsibleTrigger className="w-full p-4 flex items-center justify-between hover:bg-muted/50 transition-colors">
              <h2 className="text-lg font-semibold">🤽 Opponents</h2>
              <ChevronDown className="h-5 w-5 transition-transform duration-200 data-[state=open]:rotate-180" />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="p-4 pt-0 space-y-2">
                {opponents.map((opponent) => (
                  <Card key={opponent.id} className="p-3 flex items-center justify-between">
                    <div className="flex flex-col">
                      <span className="font-medium">{opponent.name}</span>
                      {opponent.gameCount !== undefined && opponent.gameCount > 0 && (
                        <span className="text-xs text-muted-foreground">
                          {opponent.gameCount} game{opponent.gameCount !== 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setEditOpponent(opponent)}
                        title="Edit opponent"
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      {opponent.gameCount !== undefined && opponent.gameCount > 0 ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setReassignOpponent(opponent)}
                          title="Reassign games and delete"
                        >
                          <RefreshCw className="h-4 w-4 text-orange-500" />
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDeleteOpponent(opponent.id)}
                          title="Delete opponent"
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </Card>
                ))}
                {opponents.length === 0 && (
                  <div className="text-center text-muted-foreground py-8">
                    No opponents added yet
                  </div>
                )}
              </div>
            </CollapsibleContent>
          </Card>
        </Collapsible>

        {/* Delete Game Section - Collapsible */}
        {games.length > 0 && (
          <Collapsible defaultOpen={false}>
            <Card className="border-destructive/30">
              <CollapsibleTrigger className="w-full p-4 flex items-center justify-between hover:bg-muted/50 transition-colors">
                <h2 className="text-lg font-semibold">🗑️ Delete Game</h2>
                <ChevronDown className="h-5 w-5 transition-transform duration-200 data-[state=open]:rotate-180" />
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="p-4 pt-0">
                  <p className="text-sm text-muted-foreground mb-4">
                    Permanently delete a game and all its stats, periods, and events. This cannot be undone.
                  </p>
                  <div className="space-y-2">
                    {games.map((game) => {
                      const gameDate = parseLocalDate(game.date).toLocaleDateString();
                      const gameTypeLabel = game.game_type === 'tournament' ? 'Tournament' : 
                                           game.game_type === 'playoff' ? 'Playoff' : 'League';
                      return (
                        <Card key={game.id} className="p-3 flex items-center justify-between">
                          <div className="space-y-1">
                            <div className="font-medium">vs {game.opponent}</div>
                            <div className="text-sm text-muted-foreground">
                              {gameDate} • {gameTypeLabel}
                              {game.status === 'completed' && ' • Completed'}
                            </div>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeleteGameId(game.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </Card>
                      );
                    })}
                  </div>
                </div>
              </CollapsibleContent>
            </Card>
          </Collapsible>
        )}

        {/* Delete Team Section - Only for Owners */}
        {isOwner && (
          <Collapsible defaultOpen={false}>
            <Card className="border-destructive">
              <CollapsibleTrigger className="w-full p-4 flex items-center justify-between hover:bg-muted/50 transition-colors">
                <h2 className="text-lg font-semibold text-destructive">⚠️ Delete Team</h2>
                <ChevronDown className="h-5 w-5 transition-transform duration-200 data-[state=open]:rotate-180" />
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="p-4 pt-0 space-y-4">
                  <div className="bg-destructive/10 border border-destructive/30 rounded-lg p-4 space-y-2">
                    <p className="font-semibold text-destructive">⚠️ Warning: This action is permanent and cannot be undone!</p>
                    <p className="text-sm text-muted-foreground">
                      Deleting your team will permanently remove:
                    </p>
                    <ul className="list-disc list-inside text-sm text-muted-foreground space-y-1 ml-2">
                      <li>All team information and settings</li>
                      <li>All games and their statistics</li>
                      <li>All player records and performance data</li>
                      <li>All team member access and invitations</li>
                      <li>All periods, scores, and event data</li>
                    </ul>
                    <p className="text-sm font-semibold text-destructive mt-3">
                      All team members will lose access to this team's data immediately.
                    </p>
                  </div>
                  <Button
                    variant="destructive"
                    onClick={() => setShowDeleteTeamDialog(true)}
                    className="w-full"
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete Team Permanently
                  </Button>
                </div>
              </CollapsibleContent>
              </Card>
            </Collapsible>
          )}
          </>
        )}
      </div>

      {/* Delete Team Confirmation Dialog */}
      <AlertDialog open={showDeleteTeamDialog} onOpenChange={setShowDeleteTeamDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive">Delete Team: {team?.name}</AlertDialogTitle>
            <AlertDialogDescription>
              <p className="font-semibold mb-2">Are you absolutely sure?</p>
              <p className="mb-3">This will permanently delete everything associated with your team:</p>
              <ul className="list-disc list-inside space-y-1 mb-3">
                <li><strong>{games.length}</strong> game{games.length !== 1 ? 's' : ''} and all their statistics</li>
                <li>All player records and performance data</li>
                <li><strong>{teamMembers.length}</strong> team member{teamMembers.length !== 1 ? 's' : ''} will lose access</li>
                <li>All periods, scores, timeouts, and event data</li>
                <li>Team invitations and settings</li>
              </ul>
              <p className="font-bold text-destructive">
                This action cannot be undone. All data will be permanently lost.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDeleteTeam}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Yes, Delete Team Permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deleteGameId} onOpenChange={(open) => !open && setDeleteGameId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Game</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this game? This will permanently delete:
              <ul className="list-disc list-inside mt-2 space-y-1">
                <li>The game record</li>
                <li>All stat events and player statistics</li>
                <li>All period data and scores</li>
                <li>All recent events</li>
              </ul>
              <p className="mt-3 font-semibold text-destructive">
                This action cannot be undone and all data will be permanently lost.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDeleteGame}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete Game
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit Opponent Dialog */}
      <EditOpponentDialog
        open={!!editOpponent}
        onOpenChange={(open) => !open && setEditOpponent(null)}
        opponent={editOpponent}
        onSave={handleEditOpponent}
      />

      {/* Reassign Opponent Dialog */}
      <ReassignOpponentDialog
        open={!!reassignOpponent}
        onOpenChange={(open) => !open && setReassignOpponent(null)}
        opponent={reassignOpponent}
        availableOpponents={opponents}
        onReassignAndDelete={handleReassignAndDelete}
      />
    </div>
  );
}