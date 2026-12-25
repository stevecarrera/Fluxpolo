import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

interface LandingStats {
  statsLogged: number;
  gamesTracked: number;
  playersTracked: number;
}

const DEFAULT_STATS = [
  { value: 1738, label: "Stats Logged", color: "#2D7FF9" },
  { value: 56, label: "Games Tracked", color: "#60A5FA" },
  { value: 361, label: "Players Tracked", color: "#1D4ED8" },
];

const calculateMaxValue = (value: number): number => {
  // Set max to ~135% of value for 70-75% ring fill
  const raw = Math.ceil(value * 1.35);
  // Round to nice numbers
  if (raw < 100) return Math.ceil(raw / 10) * 10;
  if (raw < 1000) return Math.ceil(raw / 50) * 50;
  return Math.ceil(raw / 500) * 500;
};

const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);

const formatNumber = (num: number): string => {
  return num.toLocaleString();
};

interface RingProps {
  value: number;
  maxValue: number;
  label: string;
  color: string;
  isVisible: boolean;
}

const Ring = ({ value, maxValue, label, color, isVisible }: RingProps) => {
  const [displayValue, setDisplayValue] = useState(0);
  const [progress, setProgress] = useState(0);
  const animationRef = useRef<number>();
  const startTimeRef = useRef<number>();
  const lastUpdateRef = useRef<number>(0);
  
  const size = 140;
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const targetProgress = value / maxValue;

  useEffect(() => {
    if (!isVisible) return;

    const duration = 1500;
    const updateInterval = 50;
    startTimeRef.current = undefined;
    lastUpdateRef.current = 0;

    const animate = (timestamp: number) => {
      if (!startTimeRef.current) startTimeRef.current = timestamp;
      const elapsed = timestamp - startTimeRef.current;
      const rawProgress = Math.min(elapsed / duration, 1);
      const easedProgress = easeOutCubic(rawProgress);

      if (timestamp - lastUpdateRef.current > updateInterval || rawProgress >= 1) {
        lastUpdateRef.current = timestamp;
        setDisplayValue(Math.floor(easedProgress * value));
        setProgress(easedProgress * targetProgress);
      }

      if (rawProgress < 1) {
        animationRef.current = requestAnimationFrame(animate);
      } else {
        setDisplayValue(value);
        setProgress(targetProgress);
      }
    };

    animationRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [isVisible, value, targetProgress]);

  const strokeDashoffset = circumference * (1 - progress);

  return (
    <div className="flex flex-col items-center">
      <div 
        className="relative rounded-full bg-card"
        style={{ 
          width: size, 
          height: size,
          boxShadow: `
            8px 8px 16px rgba(0, 0, 0, 0.08),
            -4px -4px 12px rgba(255, 255, 255, 0.9),
            inset 1px 1px 2px rgba(255, 255, 255, 0.5)
          `
        }}
      >
        <svg width={size} height={size} className="transform -rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-muted/20"
          />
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
        <div className="absolute inset-0 flex items-center justify-center">
          <span 
            className="text-2xl font-bold"
            style={{ color }}
          >
            {formatNumber(displayValue)}
          </span>
        </div>
      </div>
      <p className="mt-3 text-sm font-medium text-muted-foreground">{label}</p>
    </div>
  );
};

export default function AnimatedStatsRings() {
  const [isVisible, setIsVisible] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const { data: stats } = useQuery({
    queryKey: ['landing-stats'],
    queryFn: async (): Promise<LandingStats> => {
      const { data, error } = await supabase.functions.invoke('get-landing-stats');
      if (error) throw error;
      return data;
    },
    staleTime: 1000 * 60 * 60, // 1 hour cache
    gcTime: 1000 * 60 * 60 * 24, // Keep in cache for 24 hours
    retry: 1,
  });

  const statsData = stats 
    ? [
        { value: stats.statsLogged, label: "Stats Logged", color: "#2D7FF9" },
        { value: stats.gamesTracked, label: "Games Tracked", color: "#60A5FA" },
        { value: stats.playersTracked, label: "Players Tracked", color: "#1D4ED8" },
      ]
    : DEFAULT_STATS;

  useEffect(() => {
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
  }, []);

  return (
    <section ref={containerRef} className="py-8">
      <div className="container mx-auto px-4">
        <div className="max-w-4xl mx-auto">
          <h2 
            className={`text-2xl md:text-3xl font-bold mb-12 text-center text-foreground transition-all duration-700 ${
              isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
            }`}
          >
            Trusted by Coaches. Proven in Games. Powered by Real Data.
          </h2>
          <div className="flex flex-col md:flex-row items-center justify-center gap-8 md:gap-16">
            {statsData.map((stat, index) => (
              <div
                key={stat.label}
                className={`transition-all duration-700 ${
                  isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"
                }`}
                style={{ transitionDelay: `${index * 150}ms` }}
              >
                <Ring
                  value={stat.value}
                  maxValue={calculateMaxValue(stat.value)}
                  label={stat.label}
                  color={stat.color}
                  isVisible={isVisible}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
