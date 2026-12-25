import { useState, useEffect } from 'react';
import { Wifi, WifiOff, RefreshCw, CheckCircle2, AlertTriangle, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export function SyncStatusBadge() {
  const { isOnline, isSyncing, pendingCount, syncPendingStats, clearAllPending } = useOfflineSync();
  const { session } = useAuth();
  const [offlineReady, setOfflineReady] = useState<boolean | null>(null);
  const [showClearDialog, setShowClearDialog] = useState(false);

  // Check offline readiness
  useEffect(() => {
    const checkReadiness = () => {
      if (!session) {
        setOfflineReady(false);
        return;
      }

      // Check if session is recent (within last 23 hours to be safe)
      const sessionAge = Date.now() - (session.expires_at || 0) * 1000;
      const sessionValid = sessionAge < 23 * 60 * 60 * 1000; // 23 hours

      setOfflineReady(sessionValid);
    };

    checkReadiness();
    const interval = setInterval(checkReadiness, 60000); // Check every minute

    return () => clearInterval(interval);
  }, [session]);

  if (isOnline && pendingCount === 0 && !isSyncing) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="outline" className="gap-1 bg-green-500/10 text-green-600 border-green-500/20">
            {offlineReady ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : (
              <Wifi className="h-3 w-3" />
            )}
            Online {offlineReady && '✓'}
          </Badge>
        </TooltipTrigger>
        <TooltipContent>
          <div className="space-y-1">
            <p className="font-semibold">Connected and synced</p>
            {offlineReady ? (
              <p className="text-xs text-green-600">Ready for offline use</p>
            ) : (
              <p className="text-xs text-amber-600">Click "Prepare for Offline" before going offline</p>
            )}
          </div>
        </TooltipContent>
      </Tooltip>
    );
  }

  if (isSyncing) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="outline" className="gap-1 bg-blue-500/10 text-blue-600 border-blue-500/20">
            <RefreshCw className="h-3 w-3 animate-spin" />
            Syncing {pendingCount}
          </Badge>
        </TooltipTrigger>
        <TooltipContent>
          <p>Syncing {pendingCount} pending stat{pendingCount !== 1 ? 's' : ''}</p>
        </TooltipContent>
      </Tooltip>
    );
  }

  if (!isOnline && pendingCount > 0) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="outline" className="gap-1 bg-amber-500/10 text-amber-600 border-amber-500/20">
            <WifiOff className="h-3 w-3" />
            Offline ({pendingCount})
          </Badge>
        </TooltipTrigger>
        <TooltipContent>
          <p>{pendingCount} stat{pendingCount !== 1 ? 's' : ''} pending sync</p>
        </TooltipContent>
      </Tooltip>
    );
  }

  if (isOnline && pendingCount > 0) {
    return (
      <>
        <ContextMenu>
          <ContextMenuTrigger asChild>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={syncPendingStats}
                  className="gap-1 h-6 px-2 bg-blue-500/10 text-blue-600 border-blue-500/20 hover:bg-blue-500/20"
                >
                  <RefreshCw className="h-3 w-3" />
                  Sync {pendingCount}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Click to sync {pendingCount} pending stat{pendingCount !== 1 ? 's' : ''}</p>
                <p className="text-xs text-muted-foreground">Right-click for options</p>
              </TooltipContent>
            </Tooltip>
          </ContextMenuTrigger>
          <ContextMenuContent>
            <ContextMenuItem onClick={syncPendingStats}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Retry Sync
            </ContextMenuItem>
            <ContextMenuItem 
              onClick={() => setShowClearDialog(true)} 
              className="text-destructive"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Clear Queue
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
        
        <AlertDialog open={showClearDialog} onOpenChange={setShowClearDialog}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Clear pending stats?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently delete {pendingCount} pending stat{pendingCount !== 1 ? 's' : ''} from the queue. 
                This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction 
                onClick={() => {
                  clearAllPending();
                  setShowClearDialog(false);
                }}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                Clear Queue
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="outline" className={`gap-1 ${offlineReady ? 'bg-amber-500/10 text-amber-600 border-amber-500/20' : 'bg-red-500/10 text-red-600 border-red-500/20'}`}>
          {offlineReady ? (
            <AlertTriangle className="h-3 w-3" />
          ) : (
            <WifiOff className="h-3 w-3" />
          )}
          Offline {offlineReady && '⚠'}
        </Badge>
      </TooltipTrigger>
      <TooltipContent>
        <div className="space-y-1">
          <p className="font-semibold">No internet connection</p>
          {offlineReady ? (
            <p className="text-xs text-amber-600">Session valid - stats will queue for sync</p>
          ) : (
            <>
              <p className="text-xs text-red-600">Session may be expired - log in when online</p>
              <p className="text-xs text-muted-foreground mt-2">Navigate to Auth page to re-authenticate</p>
            </>
          )}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}
