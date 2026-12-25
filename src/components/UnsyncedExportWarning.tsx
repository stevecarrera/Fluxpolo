import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Loader2, RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSyncContext } from "@/contexts/SyncContext";
import { countUnsyncedForGames } from "@/lib/offlineGameData";
import { cn } from "@/lib/utils";

interface UnsyncedExportWarningProps {
  /** Single game export */
  gameId?: string | null;
  /** Season / multi-game export */
  gameIds?: string[];
  className?: string;
}

/**
 * Amber banner shown next to export controls when the selected game(s) still
 * have offline events waiting to sync, with a one-tap Sync Now button.
 */
export function UnsyncedExportWarning({ gameId, gameIds, className }: UnsyncedExportWarningProps) {
  const { isOnline, isSyncing, pendingCount, syncPendingStats } = useSyncContext();
  const [unsynced, setUnsynced] = useState(0);

  const idsKey = useMemo(
    () => [...(gameId ? [gameId] : []), ...(gameIds || [])].filter(Boolean).join(","),
    [gameId, gameIds],
  );

  // Recount whenever the selection changes, the queue changes, or a sync finishes
  useEffect(() => {
    let cancelled = false;
    const ids = idsKey ? idsKey.split(",") : [];
    countUnsyncedForGames(ids)
      .then((count) => {
        if (!cancelled) setUnsynced(count);
      })
      .catch(() => {
        if (!cancelled) setUnsynced(0);
      });
    return () => {
      cancelled = true;
    };
  }, [idsKey, pendingCount, isSyncing]);

  if (unsynced <= 0) return null;

  return (
    <div
      role="alert"
      data-testid="unsynced-export-warning"
      className={cn(
        "flex flex-col gap-3 rounded-xl border border-skip bg-skip/15 p-3 text-foreground sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="flex items-start gap-2 text-sm">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-skip" />
        <div>
          <p className="font-semibold">
            {unsynced} unsynced offline event{unsynced !== 1 ? "s" : ""} won't be included in the export until synced.
          </p>
          {!isOnline && (
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <WifiOff className="h-3 w-3" />
              You're offline. Sync when the connection is back.
            </p>
          )}
        </div>
      </div>
      <Button
        type="button"
        size="sm"
        onClick={() => syncPendingStats()}
        disabled={!isOnline || isSyncing}
        className="shrink-0 gap-2 bg-skip text-skip-foreground hover:bg-skip/90"
      >
        {isSyncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
        {isSyncing ? "Syncing..." : "Sync Now"}
      </Button>
    </div>
  );
}
