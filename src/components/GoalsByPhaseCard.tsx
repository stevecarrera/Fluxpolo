import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface Props {
  gameIds: string[];
}

type PhaseKey = "attack" | "counter_attack" | "xtra_man" | "five_meter" | "center" | "unspecified";

const PHASE_ORDER: PhaseKey[] = ["attack", "counter_attack", "xtra_man", "five_meter", "center", "unspecified"];
const PHASE_LABEL: Record<PhaseKey, string> = {
  attack: "Attack",
  counter_attack: "Counter Attack",
  xtra_man: "6v5 Goal",
  five_meter: "5-Meter",
  center: "Center",
  unspecified: "Unspecified",
};

const GOAL_FOR_TYPES = ["goal", "ejection_shot_made", "five_meter_taken_made", "direct_shot_made"];
const GOAL_AGAINST_TYPES = ["goal_against", "five_meter_goal_against", "five_on_six_goal_against"];

function classify(statType: string, value: any): PhaseKey {
  const explicit = value && typeof value === "object" ? (value as any).phase : null;
  if (explicit && ["attack", "counter_attack", "xtra_man", "center", "five_meter"].includes(explicit)) return explicit;
  // Auto-map legacy events
  if (statType === "ejection_shot_made" || statType === "five_on_six_goal_against") return "xtra_man";
  if (statType === "five_meter_taken_made" || statType === "five_meter_goal_against") return "five_meter";
  return "unspecified";
}

export function GoalsByPhaseCard({ gameIds }: Props) {
  const [loading, setLoading] = useState(true);
  const [forCounts, setForCounts] = useState<Record<PhaseKey, number>>({ attack: 0, counter_attack: 0, xtra_man: 0, five_meter: 0, center: 0, unspecified: 0 });
  const [againstCounts, setAgainstCounts] = useState<Record<PhaseKey, number>>({ attack: 0, counter_attack: 0, xtra_man: 0, five_meter: 0, center: 0, unspecified: 0 });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!gameIds || gameIds.length === 0) {
        setForCounts({ attack: 0, counter_attack: 0, xtra_man: 0, five_meter: 0, center: 0, unspecified: 0 });
        setAgainstCounts({ attack: 0, counter_attack: 0, xtra_man: 0, five_meter: 0, center: 0, unspecified: 0 });
        setLoading(false);
        return;
      }
      setLoading(true);
      const { data } = await supabase
        .from("stat_events")
        .select("stat_type, value")
        .in("game_id", gameIds)
        .in("stat_type", [...GOAL_FOR_TYPES, ...GOAL_AGAINST_TYPES]);

      if (cancelled) return;

      const f: Record<PhaseKey, number> = { attack: 0, counter_attack: 0, xtra_man: 0, five_meter: 0, center: 0, unspecified: 0 };
      const a: Record<PhaseKey, number> = { attack: 0, counter_attack: 0, xtra_man: 0, five_meter: 0, center: 0, unspecified: 0 };
      (data || []).forEach((row: any) => {
        const key = classify(row.stat_type, row.value);
        if (GOAL_FOR_TYPES.includes(row.stat_type)) f[key] += 1;
        else a[key] += 1;
      });
      setForCounts(f);
      setAgainstCounts(a);
      setLoading(false);
    }
    load();
    return () => { cancelled = true; };
  }, [gameIds.join(",")]);

  const totalFor = Object.values(forCounts).reduce((s, n) => s + n, 0);
  const totalAgainst = Object.values(againstCounts).reduce((s, n) => s + n, 0);

  if (loading) {
    return <Card className="p-4"><Skeleton className="h-40 w-full" /></Card>;
  }

  return (
    <Card className="p-4">
      <div className="text-lg font-semibold mb-3">Goals by Phase</div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <PhaseTable title="Goals For" counts={forCounts} total={totalFor} accent="text-emerald-600" />
        <PhaseTable title="Goals Against" counts={againstCounts} total={totalAgainst} accent="text-rose-600" />
      </div>
    </Card>
  );
}

function PhaseTable({ title, counts, total, accent }: { title: string; counts: Record<PhaseKey, number>; total: number; accent: string }) {
  return (
    <div>
      <div className={`text-sm font-semibold mb-2 ${accent}`}>{title} <span className="text-muted-foreground font-normal">({total})</span></div>
      <div className="space-y-1">
        {PHASE_ORDER.map((k) => {
          const n = counts[k];
          const pct = total > 0 ? Math.round((n / total) * 100) : 0;
          return (
            <div key={k} className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">{PHASE_LABEL[k]}</span>
              <span className="tabular-nums">{n} <span className="text-muted-foreground">({pct}%)</span></span>
            </div>
          );
        })}
      </div>
    </div>
  );
}