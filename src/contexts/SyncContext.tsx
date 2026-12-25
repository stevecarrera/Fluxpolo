import { createContext, useContext, useState, useCallback, useEffect, useRef, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import {
  getPendingStats,
  clearPendingStat,
  getPendingTimeouts,
  clearPendingTimeout,
  clearAllPendingStats,
  clearAllPendingTimeouts,
  getPendingPeriods,
  clearPendingPeriod,
  clearAllPendingPeriods,
  remapPendingPeriodId,
  getCachedPeriods,
  cachePeriods,
  getResolvedOfflinePeriods,
  rememberResolvedOfflinePeriod,
} from '@/lib/offline';
import { isOfflinePeriodId } from '@/lib/offlineMerge';
import { resolvePendingPeriods } from '@/lib/pendingPeriodSync';
import { refreshGameEventCache } from '@/lib/offlineGameData';
import { createInFlightGuard } from '@/lib/syncLock';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { toast } from '@/hooks/use-toast';

/** How often queued items are retried in the background while online. */
export const AUTO_SYNC_INTERVAL_MS = 45_000;

interface SyncOptions {
  /** Set by automatic triggers (reconnect, tab focus, timer) to keep retries quiet. */
  background?: boolean;
}

interface SyncContextType {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  syncPendingStats: (options?: SyncOptions | unknown) => Promise<void>;
  updatePendingCount: () => Promise<void>;
  registerSyncCallback: (callback: () => void) => void;
  unregisterSyncCallback: (callback: () => void) => void;
  clearAllPending: () => Promise<void>;
}

const SyncContext = createContext<SyncContextType | undefined>(undefined);

async function countPending() {
  const [pendingStats, pendingTimeouts, pendingPeriods] = await Promise.all([
    getPendingStats(),
    getPendingTimeouts(),
    getPendingPeriods(),
  ]);
  return pendingStats.length + pendingTimeouts.length + pendingPeriods.length;
}

export function SyncProvider({ children }: { children: ReactNode }) {
  const isOnline = useOnlineStatus();
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [syncCallbacks] = useState<Set<() => void>>(new Set());
  // Synchronous in-flight guard shared by every trigger (auto-sync, timer,
  // tab focus, manual Sync button) so a sync can never overlap itself.
  const syncLockRef = useRef(createInFlightGuard());
  // Failure count already reported, so background retries stay quiet until something changes.
  const lastReportedFailCountRef = useRef(0);

  const updatePendingCount = useCallback(async () => {
    setPendingCount(await countPending());
  }, []);

  const registerSyncCallback = useCallback((callback: () => void) => {
    syncCallbacks.add(callback);
  }, [syncCallbacks]);

  const unregisterSyncCallback = useCallback((callback: () => void) => {
    syncCallbacks.delete(callback);
  }, [syncCallbacks]);

  const syncPendingStats = useCallback(async (options?: SyncOptions | unknown) => {
    // The Sync button passes its click event here, so only an explicit flag counts.
    const background = (options as SyncOptions | undefined)?.background === true;

    if (!navigator.onLine) {
      console.log('[SyncContext] Skipping sync - offline');
      return;
    }

    // Check and take the lock in the same tick to prevent overlapping syncs
    if (!syncLockRef.current.tryAcquire()) {
      console.log('[SyncContext] Sync already in progress, skipping');
      return;
    }

    let successCount = 0;
    let failCount = 0;
    const affectedGameIds = new Set<string>();

    try {
      if ((await countPending()) === 0) {
        return;
      }

      setIsSyncing(true);

      // 1. Periods started offline go first: queued stats and timeouts point at them.
      for (const [tempId, realId] of Object.entries(getResolvedOfflinePeriods())) {
        await remapPendingPeriodId(tempId, realId);
      }

      const periodResult = await resolvePendingPeriods({
        getPendingPeriods,
        findPeriod: async (gameId, periodNumber) => {
          const { data, error } = await (supabase.from as any)('periods')
            .select('*')
            .eq('game_id', gameId)
            .eq('period_number', periodNumber)
            .order('created_at', { ascending: true })
            .limit(1);
          if (error) throw error;
          return data?.[0] ?? null;
        },
        insertPeriod: async (gameId, periodNumber) => {
          const { data, error } = await (supabase.from as any)('periods')
            .insert({ game_id: gameId, period_number: periodNumber })
            .select()
            .single();
          if (error) throw error;
          return data;
        },
        remapPendingPeriodId,
        getCachedPeriods,
        cachePeriods,
        clearPendingPeriod,
        storage: localStorage,
        rememberResolved: rememberResolvedOfflinePeriod,
      });

      successCount += periodResult.resolved.length;
      failCount += periodResult.failed.length;
      periodResult.resolved.forEach((p) => affectedGameIds.add(p.gameId));
      const unresolvedPeriodIds = new Set(periodResult.failed.map((p) => p.id));

      // 2. Read the queues after remapping so every item carries its real period id.
      const pendingStats = await getPendingStats();
      const pendingTimeouts = await getPendingTimeouts();

      console.log(`[SyncContext] Starting sync: ${periodResult.resolved.length} periods, ${pendingStats.length} stats, ${pendingTimeouts.length} timeouts`);

      // Sync stats with deduplication check
      for (const event of pendingStats) {
        // Its period could not be created yet: leave it queued for the next attempt.
        if (isOfflinePeriodId(event.periodId)) {
          // A temp period with nothing left to create it from can never sync: report it.
          if (!unresolvedPeriodIds.has(event.periodId)) failCount++;
          continue;
        }

        try {
          // Idempotent dedup: if this exact queued event was already inserted on
          // a previous sync attempt, the row carries our __offline_uid marker.
          // Legacy queued events without a uid fall through to insert; the
          // server has no strict uniqueness so a rare pre-fix duplicate is
          // preferable to silently dropping legitimate stats.
          const offlineUid =
            event.value && typeof event.value === 'object'
              ? (event.value as any).__offline_uid
              : null;
          if (offlineUid) {
            const { data: existing } = await supabase
              .from('stat_events')
              .select('id')
              .eq('game_id', event.gameId)
              .contains('value', { __offline_uid: offlineUid })
              .maybeSingle();

            if (existing) {
              console.log('[SyncContext] Event already synced (uid match), clearing from queue');
              await clearPendingStat(event.id);
              affectedGameIds.add(event.gameId);
              successCount++;
              continue;
            }
          }

          const { error } = await supabase.from('stat_events').insert({
            game_id: event.gameId,
            period_id: event.periodId,
            player_id: event.playerId,
            stat_type: event.statType,
            game_clock_seconds: event.gameClockSeconds,
            value: event.value,
          });

          if (!error) {
            await clearPendingStat(event.id);
            affectedGameIds.add(event.gameId);
            successCount++;
          } else {
            // Check if it's an RLS policy error
            const isRLSError = error.message?.includes('row-level security') ||
                              error.message?.includes('violates') ||
                              error.code === 'PGRST301';

            if (isRLSError) {
              console.error('[SyncContext] RLS policy rejected stat - session may be expired');
              // Try to refresh session once
              const { error: refreshError } = await supabase.auth.refreshSession();
              if (refreshError) {
                console.error('[SyncContext] Session refresh failed:', refreshError);
              } else {
                console.log('[SyncContext] Session refreshed successfully');
              }
            }

            console.error('[SyncContext] Failed to sync stat:', error);
            failCount++;
          }
        } catch (err) {
          console.error('[SyncContext] Error syncing stat:', err);
          failCount++;
        }
      }

      // Sync timeouts with deduplication check
      for (const timeout of pendingTimeouts) {
        if (isOfflinePeriodId(timeout.periodId)) {
          if (!unresolvedPeriodIds.has(timeout.periodId)) failCount++;
          continue;
        }

        try {
          // Check if this timeout already exists
          const { data: existing } = await supabase
            .from('timeouts')
            .select('id')
            .eq('game_id', timeout.gameId)
            .eq('period_id', timeout.periodId)
            .eq('team_type', timeout.teamType)
            .eq('timeout_type', timeout.timeoutType)
            .eq('game_clock_seconds', timeout.gameClockSeconds)
            .maybeSingle();

          if (existing) {
            console.log('[SyncContext] Duplicate timeout detected, skipping insert but clearing from queue');
            await clearPendingTimeout(timeout.id);
            affectedGameIds.add(timeout.gameId);
            successCount++;
            continue;
          }

          const { error } = await supabase.from('timeouts').insert({
            game_id: timeout.gameId,
            period_id: timeout.periodId,
            team_type: timeout.teamType,
            timeout_type: timeout.timeoutType,
            game_clock_seconds: timeout.gameClockSeconds,
          });

          if (!error) {
            await clearPendingTimeout(timeout.id);
            affectedGameIds.add(timeout.gameId);
            successCount++;
          } else if (error.code === '23505') {
            // Unique constraint violation - timeout already exists
            console.log('[SyncContext] Timeout already exists (constraint), clearing from queue');
            await clearPendingTimeout(timeout.id);
            affectedGameIds.add(timeout.gameId);
            successCount++;
          } else {
            console.error('[SyncContext] Failed to sync timeout:', error);
            failCount++;
          }
        } catch (err) {
          console.error('[SyncContext] Error syncing timeout:', err);
          failCount++;
        }
      }
    } catch (err) {
      console.error('[SyncContext] Sync stopped early:', err);
      failCount++;
    } finally {
      // Release lock and update state
      syncLockRef.current.release();
      setIsSyncing(false);
      await updatePendingCount().catch(() => {});
    }

    // Keep the offline copy of each synced game current
    affectedGameIds.forEach((gameId) => void refreshGameEventCache(gameId));

    if (successCount > 0) {
      toast({
        title: "Synced successfully",
        description: `${successCount} item${successCount > 1 ? 's' : ''} synced`,
        duration: 2000,
      });

      // Trigger all registered callbacks
      syncCallbacks.forEach(callback => callback());
    }

    if (failCount > 0) {
      // A background retry that changed nothing stays silent.
      const nothingChanged = background && successCount === 0 && failCount === lastReportedFailCountRef.current;
      if (!nothingChanged) {
        toast({
          title: "Sync incomplete",
          description: `${failCount} item${failCount > 1 ? 's' : ''} failed to sync. Will retry automatically.`,
          variant: "destructive",
        });
      }
    }
    lastReportedFailCountRef.current = failCount;

    console.log(`[SyncContext] Sync complete: ${successCount} success, ${failCount} failed`);
  }, [updatePendingCount, syncCallbacks]);

  const clearAllPending = useCallback(async () => {
    // Periods started offline disappear with the queue: drop them from the saved
    // period lists and selections so nothing new is recorded against them.
    for (const period of await getPendingPeriods()) {
      const cached = await getCachedPeriods(period.gameId);
      await cachePeriods(period.gameId, cached.filter((p: any) => !isOfflinePeriodId(p.id)));
      const key = `selectedPeriodId_${period.gameId}`;
      if (isOfflinePeriodId(localStorage.getItem(key))) localStorage.removeItem(key);
    }
    await clearAllPendingStats();
    await clearAllPendingTimeouts();
    await clearAllPendingPeriods();
    await updatePendingCount();
    syncCallbacks.forEach(callback => callback());
    toast({
      title: "Queue cleared",
      description: "All pending stats have been removed",
    });
  }, [updatePendingCount, syncCallbacks]);

  // Update pending count on mount
  useEffect(() => {
    updatePendingCount();
  }, [updatePendingCount]);

  // Background trigger: sync only when online with something queued.
  const autoSync = useCallback(async () => {
    if (!navigator.onLine || syncLockRef.current.isLocked()) return;
    try {
      const count = await countPending();
      setPendingCount(count);
      if (count > 0) {
        await syncPendingStats({ background: true });
      }
    } catch (err) {
      console.error('[SyncContext] Auto-sync check failed:', err);
    }
  }, [syncPendingStats]);

  // Sync on mount, whenever the connection comes back, and every 45 seconds while online.
  useEffect(() => {
    if (!isOnline) return;
    autoSync();
    const timer = setInterval(autoSync, AUTO_SYNC_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isOnline, autoSync]);

  // Sync when the app returns to the foreground.
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        autoSync();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [autoSync]);

  return (
    <SyncContext.Provider value={{ isOnline, isSyncing, pendingCount, syncPendingStats, updatePendingCount, registerSyncCallback, unregisterSyncCallback, clearAllPending }}>
      {children}
    </SyncContext.Provider>
  );
}

export function useSyncContext() {
  const context = useContext(SyncContext);
  if (context === undefined) {
    throw new Error('useSyncContext must be used within a SyncProvider');
  }
  return context;
}
