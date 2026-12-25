import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface SpecialSituationsData {
  sixOnFiveChances: number;
  sixOnFiveGoals: number;
  fiveOnSixSituations: number;
  fiveOnSixGoalsAllowed: number;
}

interface SpecialSituationsRingsProps {
  gameIds: string[];
}

const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);

const formatNumber = (num: number): string => {
  return num.toLocaleString();
};

interface RingProps {
  percentage: number;
  numerator: number;
  denominator: number;
  title: string;
  subtitle: string;
  color: string;
  isVisible: boolean;
}

const Ring = ({ percentage, numerator, denominator, title, subtitle, color, isVisible }: RingProps) => {
  const [displayPercentage, setDisplayPercentage] = useState(0);
  const [progress, setProgress] = useState(0);
  const [showSubtext, setShowSubtext] = useState(false);
  const animationRef = useRef<number>();
  const startTimeRef = useRef<number>();
  const lastUpdateRef = useRef<number>(0);
  
  const size = 160;
  const strokeWidth = 12;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  useEffect(() => {
    if (!isVisible) return;

    const duration = 1200;
    const updateInterval = 40;
    startTimeRef.current = undefined;
    lastUpdateRef.current = 0;

    const animate = (timestamp: number) => {
      if (!startTimeRef.current) startTimeRef.current = timestamp;
      const elapsed = timestamp - startTimeRef.current;
      const rawProgress = Math.min(elapsed / duration, 1);
      const easedProgress = easeOutCubic(rawProgress);

      if (timestamp - lastUpdateRef.current > updateInterval || rawProgress >= 1) {
        lastUpdateRef.current = timestamp;
        setDisplayPercentage(Math.floor(easedProgress * percentage));
        setProgress(easedProgress * (percentage / 100));
      }

      if (rawProgress < 1) {
        animationRef.current = requestAnimationFrame(animate);
      } else {
        setDisplayPercentage(Math.round(percentage));
        setProgress(percentage / 100);
        setTimeout(() => setShowSubtext(true), 150);
      }
    };

    animationRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [isVisible, percentage]);

  const strokeDashoffset = circumference * (1 - progress);

  return (
    <Card className="p-6 bg-card border shadow-sm">
      <h4 className="text-sm font-semibold text-muted-foreground mb-4 text-center">{title}</h4>
      <div className="flex flex-col items-center">
        <div 
          className="relative rounded-full bg-background"
          style={{ 
            width: size, 
            height: size,
            boxShadow: `
              6px 6px 12px rgba(0, 0, 0, 0.06),
              -3px -3px 8px rgba(255, 255, 255, 0.8),
              inset 1px 1px 2px rgba(255, 255, 255, 0.4)
            `
          }}
        >
          <svg width={size} height={size} className="transform -rotate-90">
            {/* Background ring */}
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth={strokeWidth}
              className="text-muted/15"
            />
            {/* Animated progress ring */}
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
            />
          </svg>
          {/* Center content */}
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span 
              className="text-3xl font-bold"
              style={{ color }}
            >
              {displayPercentage}%
            </span>
            <span 
              className={`text-xs text-muted-foreground mt-1 transition-opacity duration-300 ${
                showSubtext ? 'opacity-100' : 'opacity-0'
              }`}
            >
              {formatNumber(numerator)} / {formatNumber(denominator)}
            </span>
          </div>
        </div>
        <p className={`mt-3 text-xs text-muted-foreground text-center transition-opacity duration-300 ${
          showSubtext ? 'opacity-100' : 'opacity-0'
        }`}>
          {subtitle}
        </p>
      </div>
    </Card>
  );
};

export default function SpecialSituationsRings({ gameIds }: SpecialSituationsRingsProps) {
  const [data, setData] = useState<SpecialSituationsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isVisible, setIsVisible] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Load data when gameIds change
  useEffect(() => {
    const loadData = async () => {
      if (gameIds.length === 0) {
        setData({ sixOnFiveChances: 0, sixOnFiveGoals: 0, fiveOnSixSituations: 0, fiveOnSixGoalsAllowed: 0 });
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        // Single aggregate query for all four counts
        const { data: events, error } = await (supabase.from as any)("stat_events")
          .select("stat_type")
          .in("game_id", gameIds)
          .in("stat_type", [
          "ejection_shot_made",
            "ejection_shot_miss",
            "earned_exclusion",
            "major_foul_against",
            "five_on_six_goal_against",
            "misconduct",
            "brutality"
          ]);

        if (error) {
          console.error("Error loading special situations data:", error);
          setData({ sixOnFiveChances: 0, sixOnFiveGoals: 0, fiveOnSixSituations: 0, fiveOnSixGoalsAllowed: 0 });
          setLoading(false);
          return;
        }

        if (events && events.length > 0) {
          const sixOnFiveGoals = events.filter((e: any) => e.stat_type === "ejection_shot_made").length;
          const sixOnFiveMisses = events.filter((e: any) => e.stat_type === "ejection_shot_miss").length;
          const earnedExclusions = events.filter((e: any) => e.stat_type === "earned_exclusion").length;
          const fiveOnSixSituations = events.filter((e: any) => 
            e.stat_type === "major_foul_against" ||
            e.stat_type === "misconduct" ||
            e.stat_type === "brutality"
          ).length;
          const fiveOnSixGoalsAllowed = events.filter((e: any) => e.stat_type === "five_on_six_goal_against").length;

          setData({
            sixOnFiveChances: Math.max(earnedExclusions, sixOnFiveGoals + sixOnFiveMisses),
            sixOnFiveGoals,
            fiveOnSixSituations,
            fiveOnSixGoalsAllowed
          });
        } else {
          setData({ sixOnFiveChances: 0, sixOnFiveGoals: 0, fiveOnSixSituations: 0, fiveOnSixGoalsAllowed: 0 });
        }
      } catch (error) {
        console.error("Error loading special situations data:", error);
        setData({ sixOnFiveChances: 0, sixOnFiveGoals: 0, fiveOnSixSituations: 0, fiveOnSixGoalsAllowed: 0 });
      }

      setLoading(false);
    };

    loadData();
  }, [gameIds]);

  // Intersection observer for animation trigger
  useEffect(() => {
    // Don't set up observer while loading since containerRef isn't attached yet
    if (loading) return;
    
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.3 }
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => observer.disconnect();
  }, [loading]);

  const sixOnFivePct = data && data.sixOnFiveChances > 0
    ? (data.sixOnFiveGoals / data.sixOnFiveChances) * 100
    : 0;

  const fiveOnSixKillPct = data && data.fiveOnSixSituations > 0
    ? (1 - (data.fiveOnSixGoalsAllowed / data.fiveOnSixSituations)) * 100
    : 0;

  const kills = data ? data.fiveOnSixSituations - data.fiveOnSixGoalsAllowed : 0;

  if (loading) {
    return (
      <div className="space-y-3">
        <h3 className="text-lg font-semibold">Special Situations</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="p-6">
            <Skeleton className="h-4 w-32 mx-auto mb-4" />
            <div className="flex justify-center">
              <Skeleton className="h-40 w-40 rounded-full" />
            </div>
          </Card>
          <Card className="p-6">
            <Skeleton className="h-4 w-32 mx-auto mb-4" />
            <div className="flex justify-center">
              <Skeleton className="h-40 w-40 rounded-full" />
            </div>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="space-y-3">
      <h3 className="text-lg font-semibold">Special Situations</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Ring
          percentage={sixOnFivePct}
          numerator={data?.sixOnFiveGoals || 0}
          denominator={data?.sixOnFiveChances || 0}
          title="6-on-5 Conversion"
          subtitle={`${data?.sixOnFiveGoals || 0} Goals / ${data?.sixOnFiveChances || 0} Chances`}
          color="#2D7FF9"
          isVisible={isVisible}
        />
        <Ring
          percentage={fiveOnSixKillPct}
          numerator={kills}
          denominator={data?.fiveOnSixSituations || 0}
          title="5-on-6 Kill Rate"
          subtitle={`${kills} Stops / ${data?.fiveOnSixSituations || 0} Situations`}
          color="#5B4BDA"
          isVisible={isVisible}
        />
      </div>
    </div>
  );
}
