import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface QuarterStats {
  period_number: number;
  avg_team_score: number;
  avg_opponent_score: number;
  game_count: number;
}

interface QuarterAnalysisProps {
  selectedGameIds: string[];
}

export function QuarterAnalysis({ selectedGameIds }: QuarterAnalysisProps) {
  const [quarterStats, setQuarterStats] = useState<QuarterStats[]>([]);

  useEffect(() => {
    loadQuarterStats();
  }, [selectedGameIds]);

  const loadQuarterStats = async () => {
    // Return early if no games selected
    if (selectedGameIds.length === 0) {
      setQuarterStats([]);
      return;
    }

    const { data } = await (supabase.from as any)("vw_period_scores_calculated")
      .select("*")
      .in('game_id', selectedGameIds)
      .order('game_id')
      .order('period_number');

    if (data) {
      // Group by game_id to calculate deltas per game
      const gameMap = new Map<string, any[]>();
      data.forEach((item: any) => {
        if (!gameMap.has(item.game_id)) {
          gameMap.set(item.game_id, []);
        }
        gameMap.get(item.game_id)!.push(item);
      });

      // Calculate quarter-by-quarter deltas for each game
      const periodDeltas = new Map<number, { teamTotal: number; oppTotal: number; count: number }>();
      
      gameMap.forEach((periods) => {
        // Sort by period number
        periods.sort((a, b) => a.period_number - b.period_number);
        
        let prevTeamScore = 0;
        let prevOppScore = 0;
        
        periods.forEach((period) => {
          const periodNum = period.period_number;
          const teamDelta = period.team_score - prevTeamScore;
          const oppDelta = period.opponent_score - prevOppScore;
          
          const existing = periodDeltas.get(periodNum) || { teamTotal: 0, oppTotal: 0, count: 0 };
          periodDeltas.set(periodNum, {
            teamTotal: existing.teamTotal + teamDelta,
            oppTotal: existing.oppTotal + oppDelta,
            count: existing.count + 1,
          });
          
          prevTeamScore = period.team_score;
          prevOppScore = period.opponent_score;
        });
      });

      const stats: QuarterStats[] = Array.from(periodDeltas.entries())
        .map(([period_number, totals]) => ({
          period_number,
          avg_team_score: totals.teamTotal / totals.count,
          avg_opponent_score: totals.oppTotal / totals.count,
          game_count: totals.count,
        }))
        .sort((a, b) => a.period_number - b.period_number);

      setQuarterStats(stats);
    }
  };

  const roundToQuarter = (value: number): number => {
    return Math.round(value * 4) / 4;
  };

  const getPeriodLabel = (num: number) => {
    if (num <= 4) return `Q${num}`;
    return `OT${num - 4}`;
  };

  return (
    <div className="space-y-6">
      <Card className="p-4">
        <h3 className="text-lg font-semibold mb-4">Goals Scored by Quarter</h3>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Period</TableHead>
                <TableHead className="text-center">Avg Goals Scored</TableHead>
                <TableHead className="text-center">Games</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {quarterStats.map((stat) => (
                <TableRow key={stat.period_number}>
                  <TableCell className="font-medium">{getPeriodLabel(stat.period_number)}</TableCell>
                  <TableCell className="text-center">{roundToQuarter(stat.avg_team_score).toFixed(2)}</TableCell>
                  <TableCell className="text-center">{stat.game_count}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="text-lg font-semibold mb-4">Goals Allowed by Quarter</h3>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Period</TableHead>
                <TableHead className="text-center">Avg Goals Allowed</TableHead>
                <TableHead className="text-center">Games</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {quarterStats.map((stat) => (
                <TableRow key={stat.period_number}>
                  <TableCell className="font-medium">{getPeriodLabel(stat.period_number)}</TableCell>
                  <TableCell className="text-center">{roundToQuarter(stat.avg_opponent_score).toFixed(2)}</TableCell>
                  <TableCell className="text-center">{stat.game_count}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}