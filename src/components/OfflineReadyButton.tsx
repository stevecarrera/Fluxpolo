import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { CheckCircle2, Loader2, WifiOff, AlertCircle, Lock } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useTeamAccess } from '@/hooks/useTeamAccess';
import { supabase } from '@/integrations/supabase/client';
import { cacheGame, cachePlayers, markCachedPlayersInactive, cachePeriods, cacheTeam, getCachedGame, getCachedPlayers, getCachedPeriods, setLockedOfflineGame, getLockedOfflineGame } from '@/lib/offline';
import { refreshGameEventCache } from '@/lib/offlineGameData';
import { useToast } from '@/hooks/use-toast';

interface OfflineReadyButtonProps {
  gameId: string | null;
  teamId: string | null;
}

export function OfflineReadyButton({ gameId, teamId }: OfflineReadyButtonProps) {
  const { user } = useAuth();
  const { team, isOwner } = useTeamAccess();
  const { toast } = useToast();
  const [isPrepping, setIsPrepping] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [lockedGameInfo, setLockedGameInfo] = useState<{
    gameId: string;
    teamId: string;
    gameName: string;
  } | null>(null);

  const checkReadiness = async () => {
    if (!user || !gameId || !teamId) return false;
    
    const cachedGame = await getCachedGame(gameId);
    const cachedPlayers = (await getCachedPlayers(teamId)).filter(p => p.active !== false);
    const cachedPeriods = await getCachedPeriods(gameId);
    
    return !!(cachedGame && cachedPlayers && cachedPlayers.length > 0 && cachedPeriods.length > 0);
  };

  const prepareForOffline = async () => {
    if (!user) {
      toast({
        title: "Not Logged In",
        description: "Please log in first",
        variant: "destructive",
      });
      return;
    }

    if (!gameId || !teamId) {
      toast({
        title: "No Game Selected",
        description: "Please select a game first",
        variant: "destructive",
      });
      return;
    }

    setIsPrepping(true);

    try {
      // 1. Refresh the session to get a fresh 24-hour token
      const { error: refreshError } = await supabase.auth.refreshSession();
      if (refreshError) throw refreshError;

      // 2. Fetch and cache current game data
      const { data: game, error: gameError } = await supabase
        .from('games')
        .select('*')
        .eq('id', gameId)
        .single();

      if (gameError) throw gameError;
      if (game) {
        await cacheGame({
          ...game,
          timestamp: Date.now(),
        });
      }

      // 3. Fetch the roster and cache only active players. Deactivated ones are
      // flagged in the cache so an older cached copy cannot bring them back.
      const { data: allPlayers, error: playersError } = await supabase
        .from('players')
        .select('*')
        .eq('team_id', teamId);

      if (playersError) throw playersError;
      const players = (allPlayers || []).filter(p => p.active !== false);
      await cachePlayers(players.map(p => ({
        ...p,
        timestamp: Date.now(),
      })));
      await markCachedPlayersInactive(teamId, players.map(p => p.id));

      // 4. Fetch and cache periods for this game
      const { data: periods, error: periodsError } = await supabase
        .from('periods')
        .select('*')
        .eq('game_id', gameId)
        .order('period_number');

      if (periodsError) throw periodsError;
      if (periods) {
        await cachePeriods(gameId, periods);
      }

      // 4b. Save the events and timeouts recorded so far, so scores, the game
      // log and stats stay complete if the connection drops mid-game
      const eventsCached = await refreshGameEventCache(gameId);
      if (!eventsCached) {
        throw new Error("Could not save this game's recorded stats for offline use");
      }

      // 5. Cache team data for offline navigation
      if (team && user) {
        await cacheTeam({
          userId: user.id,
          id: team.id,
          name: team.name,
          season: team.season,
          level: team.level,
          isOwner: isOwner
        });
        console.log('[OfflineReadyButton] Team data cached for offline use');
      }

      // 6. Lock this game for offline use
      await setLockedOfflineGame(gameId, teamId, game.opponent);

      // Update locked game info in state
      setLockedGameInfo({
        gameId: gameId,
        teamId: teamId,
        gameName: `vs ${game.opponent}`
      });

      setIsReady(true);
      
      toast({
        title: "✅ Ready for Offline",
        description: (
          <div className="space-y-1 mt-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-green-600" />
              <span>Session refreshed (24hr token)</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-green-600" />
              <span>Game locked: vs {game.opponent}</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-green-600" />
              <span>{periods?.length || 0} periods cached</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-green-600" />
              <span>{players?.length || 0} players cached</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-green-600" />
              <span>Recorded stats saved for offline</span>
            </div>
            <div className="text-xs text-muted-foreground mt-2">
              You can now track stats offline for up to 24 hours
            </div>
          </div>
        ),
        duration: 5000,
      });
    } catch (error) {
      console.error('Error preparing for offline:', error);
      toast({
        title: "Preparation Failed",
        description: error instanceof Error ? error.message : "Could not prepare for offline mode",
        variant: "destructive",
      });
    } finally {
      setIsPrepping(false);
    }
  };

  // Check readiness and load locked game on mount and when dependencies change
  useEffect(() => {
    const loadOfflineState = async () => {
      // Check for locked game first
      const locked = await getLockedOfflineGame();
      if (locked) {
        setLockedGameInfo(locked);
      }
      
      // Then check readiness
      if (user && gameId && teamId) {
        const ready = await checkReadiness();
        setIsReady(ready);
      }
    };
    
    loadOfflineState();
  }, [user, gameId, teamId]);

  if (!user || !gameId || !teamId) {
    return null;
  }

  return (
    <Card className="border-primary/20 bg-primary/5">
      <CardContent className="pt-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-full ${isReady ? 'bg-green-500/10' : 'bg-amber-500/10'}`}>
              {isReady ? (
                <CheckCircle2 className="h-5 w-5 text-green-600" />
              ) : (
                <AlertCircle className="h-5 w-5 text-amber-600" />
              )}
            </div>
            <div>
              {lockedGameInfo ? (
                <>
                  <div className="font-semibold text-sm flex items-center gap-2">
                    <Lock className="h-3.5 w-3.5" />
                    Offline Mode
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {lockedGameInfo.gameName}
                  </div>
                </>
              ) : (
                <>
                  <div className="font-semibold text-sm">Offline Mode</div>
                  <div className="text-xs text-muted-foreground">
                    {isReady ? 'Ready for offline use' : 'Prepare before going offline'}
                  </div>
                </>
              )}
            </div>
          </div>
          
          <Button
            onClick={prepareForOffline}
            disabled={isPrepping}
            variant={isReady ? "outline" : "default"}
            size="sm"
            className="gap-2"
          >
            {isPrepping ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Preparing...
              </>
            ) : (
              <>
                <WifiOff className="h-4 w-4" />
                {isReady ? 'Refresh' : 'Prepare'}
              </>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
