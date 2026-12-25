import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";
import { useOnlineStatus } from "./useOnlineStatus";
import { migrateExistingTeam } from "@/utils/migrateExistingTeam";
import { cacheTeam, getCachedTeam, getCachedPlayers, clearTeamCache } from "@/lib/offline";

interface Team {
  id: string;
  name: string;
  level: string;
  season: string;
}

interface UserRole {
  role: "owner" | "collaborator";
  team: Team;
}

const ACTIVE_TEAM_KEY_PREFIX = "fluxpolo_active_team_id:";

function readActiveTeamId(userId: string): string | null {
  try {
    return localStorage.getItem(ACTIVE_TEAM_KEY_PREFIX + userId);
  } catch {
    return null;
  }
}

function writeActiveTeamId(userId: string, teamId: string | null) {
  try {
    if (teamId) localStorage.setItem(ACTIVE_TEAM_KEY_PREFIX + userId, teamId);
    else localStorage.removeItem(ACTIVE_TEAM_KEY_PREFIX + userId);
  } catch {
    // ignore
  }
}

// Last team data loaded on this page load. Every screen calls useTeamAccess on
// its own, so a new screen starts from this instead of from "loading", and
// still refreshes in the background.
interface TeamSnapshot {
  userId: string;
  team: Team | null;
  teams: Team[];
  roleByTeamId: Record<string, "owner" | "collaborator">;
  isOwner: boolean;
}
let teamSnapshot: TeamSnapshot | null = null;

export function useTeamAccess() {
  const { user, loading: authLoading } = useAuth();
  const isOnline = useOnlineStatus();
  const known = teamSnapshot && user && teamSnapshot.userId === user.id ? teamSnapshot : null;
  const [team, setTeam] = useState<Team | null | undefined>(() => (known ? known.team : undefined));
  const [teams, setTeams] = useState<Team[]>(() => known?.teams ?? []);
  const [roleByTeamId, setRoleByTeamId] = useState<Record<string, "owner" | "collaborator">>(
    () => known?.roleByTeamId ?? {},
  );
  const [isOwner, setIsOwner] = useState(() => known?.isOwner ?? false);
  const [loading, setLoading] = useState(() => !known);
  // Which user the team data currently held was loaded for.
  const loadedForUserId = useRef<string | null>(known ? known.userId : null);

  const pickActive = (list: Array<UserRole>, userId: string): UserRole | null => {
    if (list.length === 0) return null;
    const storedId = readActiveTeamId(userId);
    const stored = storedId ? list.find((r) => r.team?.id === storedId) : null;
    return stored ?? list[0];
  };

  const fetchTeam = async (): Promise<Team | null> => {
    if (!user) {
      teamSnapshot = null;
      loadedForUserId.current = null;
      setTeam(null);
      setTeams([]);
      setRoleByTeamId({});
      setIsOwner(false);
      setLoading(false);
      return null;
    }

    try {
      // If offline, try to load from cache first
      if (!isOnline) {
        console.log('[useTeamAccess] Offline - loading from cache');
        const cachedTeamData = await getCachedTeam(user.id);
        
        if (cachedTeamData) {
        console.log('[useTeamAccess] Found cached team:', cachedTeamData);
          const cachedTeam = {
            id: cachedTeamData.id,
            name: cachedTeamData.name,
            season: cachedTeamData.season,
            level: cachedTeamData.level
          };
          setTeam(cachedTeam);
          setTeams([cachedTeam]);
          setRoleByTeamId({ [cachedTeam.id]: cachedTeamData.isOwner ? "owner" : "collaborator" });
          setIsOwner(cachedTeamData.isOwner);
          setLoading(false);
          return cachedTeam;
        }
        
        // Fallback: try to get team info from cached players
        console.log('[useTeamAccess] No cached team found, checking cached players...');
        const cachedPlayers = await getCachedPlayers();
        
        if (cachedPlayers && cachedPlayers.length > 0) {
          const teamId = cachedPlayers[0].team_id;
          console.log('[useTeamAccess] Found team ID from cached players:', teamId);
          
        // Create a minimal team object from player data
          const minimalTeam = {
            id: teamId,
            name: 'My Team', // Placeholder name since we don't have it cached
            season: '',
            level: ''
          };
          setTeam(minimalTeam);
          setTeams([minimalTeam]);
          setRoleByTeamId({ [minimalTeam.id]: "collaborator" });
          setIsOwner(false); // Conservative default
          setLoading(false);
          return minimalTeam;
        }
        
        console.log('[useTeamAccess] No cached team or players found');
        setTeam(null);
        setTeams([]);
        setRoleByTeamId({});
        setIsOwner(false);
        setLoading(false);
        return null;
      }

      // Online - check cache first for instant rendering
      console.log('[useTeamAccess] Online - checking cache first');
      const cachedTeamData = await getCachedTeam(user.id);
      
      if (cachedTeamData) {
        console.log('[useTeamAccess] Using cached team for instant render:', cachedTeamData);
        const cachedTeam = {
          id: cachedTeamData.id,
          name: cachedTeamData.name,
          season: cachedTeamData.season,
          level: cachedTeamData.level
        };
        setTeam(cachedTeam);
        setTeams((prev) => (prev.length ? prev : [cachedTeam]));
        setRoleByTeamId((prev) =>
          Object.keys(prev).length ? prev : { [cachedTeam.id]: cachedTeamData.isOwner ? "owner" : "collaborator" }
        );
        setIsOwner(cachedTeamData.isOwner);
        setLoading(false);
      }
      
      // Now fetch ALL teams the user has a role on (owner or collaborator)
      console.log('[useTeamAccess] Fetching fresh data from Supabase');
      const { data, error } = await supabase
        .from("user_roles")
        .select("role, team:teams(*)")
        .eq("user_id", user.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error("Error fetching team:", error);
        
          // If we already have cached data, don't change state on error
          if (cachedTeamData) {
            console.log('[useTeamAccess] Keeping cached data despite fetch error');
            return {
              id: cachedTeamData.id,
              name: cachedTeamData.name,
              season: cachedTeamData.season,
              level: cachedTeamData.level
            };
          }
        
        // Try to migrate an existing team automatically
        const migratedTeamId = await migrateExistingTeam(user.id);
        
        if (migratedTeamId) {
          // Successfully migrated, refetch to get the team
          const { data: refetchedData, error: refetchError } = await supabase
            .from("user_roles")
            .select("role, team:teams(*)")
            .eq("user_id", user.id)
            .order('created_at', { ascending: false });

          if (!refetchError && refetchedData && refetchedData.length > 0) {
            const list = (refetchedData as unknown as UserRole[]).filter((r) => r.team);
            const active = pickActive(list, user.id);
            const teamList = list.map((r) => r.team);
            const roleMap = Object.fromEntries(list.map((r) => [r.team.id, r.role]));
            setTeams(teamList);
            setRoleByTeamId(roleMap);
            setTeam(active?.team ?? null);
            setIsOwner(active?.role === "owner");
            if (active?.team) writeActiveTeamId(user.id, active.team.id);
          } else {
            setTeam(null);
            setTeams([]);
            setRoleByTeamId({});
            setIsOwner(false);
          }
        } else {
          // No existing team to migrate
          setTeam(null);
          setTeams([]);
          setRoleByTeamId({});
          setIsOwner(false);
        }
      } else if (data && data.length > 0) {
        const list = (data as unknown as UserRole[]).filter((r) => r.team);
        const active = pickActive(list, user.id);
        const teamList = list.map((r) => r.team);
        const roleMap = Object.fromEntries(list.map((r) => [r.team.id, r.role]));
        setTeams(teamList);
        setRoleByTeamId(roleMap);
        setTeam(active?.team ?? null);
        setIsOwner(active?.role === "owner");

        if (active?.team) {
          writeActiveTeamId(user.id, active.team.id);
          // Cache the active team data (offline cache still stores a single active team)
          await cacheTeam({
            userId: user.id,
            id: active.team.id,
            name: active.team.name,
            season: active.team.season,
            level: active.team.level,
            isOwner: active.role === "owner",
          });
          console.log('[useTeamAccess] Fresh team data cached');
          return active.team;
        }
        return null;
      } else {
        // No data from Supabase - user has no team
        console.log('[useTeamAccess] No team found in database');
        
        // If we had cached data but database returns null, clear the cache
        if (cachedTeamData) {
          console.log('[useTeamAccess] Team deleted - clearing cache');
          await clearTeamCache(user.id);
        }
        
        setTeam(null);
        setTeams([]);
        setRoleByTeamId({});
        setIsOwner(false);
        return null;
      }
    } catch (error) {
      console.error("Error in fetchTeam:", error);
      setTeam(null);
      setTeams([]);
      setRoleByTeamId({});
      setIsOwner(false);
      return null;
    } finally {
      loadedForUserId.current = user.id;
      setLoading(false);
    }
  };

  useEffect(() => {
    // Until sign-in is resolved there is no user to load a team for. Stay in
    // the loading state instead of briefly reporting "no team".
    if (authLoading) return;
    fetchTeam();
  }, [user, authLoading]);

  useEffect(() => {
    if (!user || loading || team === undefined) return;
    if (loadedForUserId.current !== user.id) return;
    teamSnapshot = { userId: user.id, team, teams, roleByTeamId, isOwner };
  }, [user, loading, team, teams, roleByTeamId, isOwner]);

  const switchTeam = async (teamId: string) => {
    if (!user) return;
    const target = teams.find((t) => t.id === teamId);
    if (!target) return;
    writeActiveTeamId(user.id, teamId);
    setTeam(target);
    const role = roleByTeamId[teamId] ?? "collaborator";
    setIsOwner(role === "owner");
    await cacheTeam({
      userId: user.id,
      id: target.id,
      name: target.name,
      season: target.season,
      level: target.level,
      isOwner: role === "owner",
    });
  };

  return {
    team,
    activeTeam: team,
    teams,
    roleByTeamId,
    isOwner,
    loading,
    refetch: fetchTeam,
    switchTeam,
  };
}
