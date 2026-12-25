import { useCallback, useState } from "react";
import { useAuth } from "@/hooks/useAuth";

const KEY_PREFIX = "fluxpolo_show_goals_by_phase";

function keyFor(userId: string | undefined) {
  return `${KEY_PREFIX}:${userId ?? "anon"}`;
}

export function getShowGoalsByPhase(userId: string | undefined): boolean {
  try {
    return localStorage.getItem(keyFor(userId)) !== "false";
  } catch {
    return true;
  }
}

export function useShowGoalsByPhase() {
  const { user } = useAuth();
  const [show, setShow] = useState<boolean>(() => getShowGoalsByPhase(user?.id));

  const setShowGoalsByPhase = useCallback(
    (value: boolean) => {
      try {
        localStorage.setItem(keyFor(user?.id), value ? "true" : "false");
      } catch {
        // ignore storage failures
      }
      setShow(value);
    },
    [user?.id]
  );

  return { showGoalsByPhase: show, setShowGoalsByPhase };
}
