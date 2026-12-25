import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";

interface StatEvent {
  id: string;
  players: {
    jersey_number: string;
    last_name: string | null;
  };
  periods?: {
    period_number: number;
  };
  stat_type: string;
  created_at: string;
  game_clock_seconds?: number;
  value?: any;
  isPending?: boolean;
}

interface RecentEventsProps {
  events: StatEvent[];
}

export function RecentEvents({ events }: RecentEventsProps) {
  const formatStatType = (type: string, value?: any) => {
    // Handle team-earned 5M
    if (type === 'earned_five_meter' && value?.team_earned) {
      const oppCap = value?.opponent_cap_number;
      return oppCap ? `Team 5M Drawn (vs #${oppCap})` : 'Team 5M Drawn';
    }

    // Handle timeout events
    if (type === 'timeout_full' || type === 'timeout_thirty') {
      const teamType = value?.team_type === 'opponent' ? 'Opp' : 'Team';
      const timeoutType = type === 'timeout_full' ? 'Full' : ':30';
      return `${teamType} TO (${timeoutType})`;
    }

    // Handle double exclusion with opponent cap number
    if (type === 'double_exclusion') {
      const oppCap = value?.opponent_cap_number;
      return oppCap ? `Double Exclusion (vs #${oppCap})` : 'Double Exclusion';
    }

    // Parse compound stat types from value field
    let baseType = type
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
    
    // Add detail suffix if present
    if (value) {
      if (value.shot_detail) {
        const detailMap: Record<string, string> = {
          'post_bar': '(Post/Bar)',
          'wide': '(Wide)',
          'field_block': '(Blocked)',
          'goalie_block': '(Saved)',
        };
        baseType += ` ${detailMap[value.shot_detail] || ''}`;
      } else if (value.miss_type) {
        const missMap: Record<string, string> = {
          'five_on_six': '(5v6 Defense)',
          'regular': '',
        };
        baseType += ` ${missMap[value.miss_type] || ''}`;
      }
    }
    
    return baseType;
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const getPeriodLabel = (num: number) => {
    if (num <= 4) return `Q${num}`;
    return `OT${num - 4}`;
  };

  return (
    <Card className="rounded-2xl shadow-sm border-gray-200 p-5 bg-white">
      <h3 className="font-semibold text-lg text-gray-900 mb-4">Recent Events</h3>
      <ScrollArea className="h-[240px]">
        <div className="space-y-2.5">
          {events.slice(0, 6).map((event) => (
            <div
              key={event.id}
              className={`rounded-xl p-3.5 transition-all ${
                event.isPending 
                  ? 'bg-amber-50 border-2 border-amber-200 hover:bg-amber-100' 
                  : 'bg-gray-50 hover:bg-gray-100'
              }`}
            >
                <div className="flex justify-between items-center mb-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-gray-900">
                    {event.value?.team_earned 
                      ? "Team" 
                      : `#${event.players.jersey_number} ${event.players.last_name || `Player #${event.players.jersey_number}`}`}
                  </span>
                  {event.isPending && (
                    <span className="text-[10px] font-semibold text-amber-600 bg-amber-100 px-1.5 py-0.5 rounded">
                      PENDING
                    </span>
                  )}
                </div>
                {event.periods && event.game_clock_seconds !== undefined && event.game_clock_seconds > 0 && (
                  <span className="text-xs text-gray-400 font-medium">
                    {getPeriodLabel(event.periods.period_number)} {formatTime(event.game_clock_seconds)}
                  </span>
                )}
              </div>
              <span className="text-xs text-gray-500 font-medium">
                {formatStatType(event.stat_type, event.value)}
              </span>
            </div>
          ))}
          {events.length === 0 && (
            <div className="text-sm text-gray-500 text-center py-4">
              No events yet
            </div>
          )}
        </div>
      </ScrollArea>
    </Card>
  );
}
