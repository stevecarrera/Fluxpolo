/**
 * Synchronous in-flight guard. tryAcquire() flips the flag in the same tick it
 * is checked, so overlapping triggers (timer, reconnect, tab focus, manual tap)
 * can never run the same work twice.
 */
export interface InFlightGuard {
  isLocked: () => boolean;
  tryAcquire: () => boolean;
  release: () => void;
  /** Runs fn unless a run is already in flight; resolves to undefined when skipped. */
  run: <T>(fn: () => Promise<T>) => Promise<T | undefined>;
}

export function createInFlightGuard(): InFlightGuard {
  let locked = false;

  const guard: InFlightGuard = {
    isLocked: () => locked,
    tryAcquire: () => {
      if (locked) return false;
      locked = true;
      return true;
    },
    release: () => {
      locked = false;
    },
    run: async (fn) => {
      if (!guard.tryAcquire()) return undefined;
      try {
        return await fn();
      } finally {
        guard.release();
      }
    },
  };

  return guard;
}
