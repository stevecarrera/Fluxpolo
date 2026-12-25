import { supabase } from "@/integrations/supabase/client";

export async function migrateExistingTeam(userId: string): Promise<string | null> {
  try {
    // Check if there are any teams without owners
    const { data: allTeams, error: teamsError } = await supabase
      .from("teams")
      .select("id");

    if (teamsError) throw teamsError;
    if (!allTeams || allTeams.length === 0) return null;

    // Check which teams have owners
    const { data: teamsWithOwners, error: rolesError } = await supabase
      .from("user_roles")
      .select("team_id");

    if (rolesError) throw rolesError;

    const ownedTeamIds = new Set(teamsWithOwners?.map((r) => r.team_id) || []);

    // Find first team without an owner
    const unownedTeam = allTeams.find((t) => !ownedTeamIds.has(t.id));

    if (unownedTeam) {
      // Assign this team to the user as owner via SECURITY DEFINER RPC
      const { error: assignError } = await supabase.rpc("claim_orphan_team", {
        team_id_input: unownedTeam.id,
      });

      if (assignError) throw assignError;

      return unownedTeam.id;
    }

    return null;
  } catch (error) {
    console.error("Error migrating existing team:", error);
    return null;
  }
}
