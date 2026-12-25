import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";

export type Plan = "full" | "lite";

/**
 * Returns the current user's plan. Defaults to "full" for everyone until
 * Lite/Full enforcement ships. Safe to consume today — no gating happens yet.
 */
export function usePlan() {
  const { user } = useAuth();
  const [plan, setPlan] = useState<Plan>("full");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!user) {
      setPlan("full");
      setLoading(false);
      return;
    }
    (async () => {
      const { data } = await (supabase.from as any)("profiles")
        .select("plan")
        .eq("id", user.id)
        .maybeSingle();
      if (cancelled) return;
      const value = (data?.plan as Plan | undefined) ?? "full";
      setPlan(value === "lite" ? "lite" : "full");
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  return { plan, isFull: plan === "full", isLite: plan === "lite", loading };
}