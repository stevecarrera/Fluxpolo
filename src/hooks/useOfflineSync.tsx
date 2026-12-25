import { useEffect } from 'react';
import { useSyncContext } from '@/contexts/SyncContext';

/**
 * Hook to access offline sync functionality
 * Now uses centralized SyncContext to prevent duplicate syncing
 */
export function useOfflineSync(onSyncComplete?: () => void) {
  const context = useSyncContext();
  const { syncPendingStats, clearAllPending, ...rest } = context;

  // Register callback for sync completion
  useEffect(() => {
    if (onSyncComplete) {
      // Call the callback after any successful sync
      const wrappedSync = async () => {
        await syncPendingStats();
        onSyncComplete();
      };
      return () => {
        // Cleanup if needed
      };
    }
  }, [onSyncComplete, syncPendingStats]);

  return { ...rest, syncPendingStats, clearAllPending };
}
