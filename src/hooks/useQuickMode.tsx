import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";

const KEY_PREFIX = "fluxpolo_quick_mode";
const CHANGE_EVENT = "fluxpolo:quick-mode-change";

function keyFor(userId: string | undefined) {
  return `${KEY_PREFIX}:${userId ?? "anon"}`;
}

/** Quick Mode is opt-in: anything other than an explicit "true" is Detailed Mode. */
export function getQuickMode(userId: string | undefined): boolean {
  try {
    return localStorage.getItem(keyFor(userId)) === "true";
  } catch {
    return false;
  }
}

export function useQuickMode() {
  const { user } = useAuth();
  const userId = user?.id;
  const [quickMode, setQuickModeState] = useState<boolean>(() => getQuickMode(userId));

  useEffect(() => {
    const sync = () => setQuickModeState(getQuickMode(userId));
    // Re-read when the signed-in user changes.
    sync();
    // Same-page changes (scoring screen toggle, Settings switch).
    window.addEventListener(CHANGE_EVENT, sync);
    // Changes made in another tab.
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === keyFor(userId)) sync();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", onStorage);
    };
  }, [userId]);

  const setQuickMode = useCallback(
    (value: boolean) => {
      try {
        localStorage.setItem(keyFor(userId), value ? "true" : "false");
      } catch {
        // ignore storage failures
      }
      setQuickModeState(value);
      window.dispatchEvent(new Event(CHANGE_EVENT));
    },
    [userId]
  );

  return { quickMode, setQuickMode };
}
