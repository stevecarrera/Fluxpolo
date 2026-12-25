import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface PlayerTileProps {
  player: {
    id: string;
    jersey_number: string;
    first_name: string | null;
    last_name: string | null;
    is_goalie: boolean;
  };
  onClick: () => void;
  stats?: {
    goals?: number;
    saves?: number;
  };
  exclusionCount?: number;
  disabled?: boolean;
  isEjected?: boolean;
  isSwitchedCap?: boolean;
  switchedCapNumber?: string;
  temporaryCapNumber?: string;
  originalCapNumber?: string;
}

export function PlayerTile({ player, onClick, stats, exclusionCount = 0, disabled = false, isEjected = false, isSwitchedCap = false, switchedCapNumber, temporaryCapNumber, originalCapNumber }: PlayerTileProps) {
  const isFouledOut = exclusionCount >= 3 || isEjected;
  const displayCapNumber = temporaryCapNumber || player.jersey_number;
  const hasWarning = exclusionCount === 2 && !isEjected;

  return (
    <div>
      <Card
        onClick={disabled ? undefined : onClick}
        className={cn(
          "bg-white/10 border border-white/20 rounded-2xl",
          "shadow-sm hover:shadow-md hover:-translate-y-1",
          "haptic-button transition-all duration-200 ease-out cursor-pointer",
          "p-3 min-h-[80px] flex flex-col items-center justify-center gap-2 relative",
          hasWarning && "ring-2 ring-yellow-400 bg-yellow-50/50",
          isFouledOut && "ring-2 ring-red-500 bg-red-50/50 opacity-60 cursor-not-allowed",
          disabled && "cursor-not-allowed opacity-50"
        )}
      >
      {temporaryCapNumber && originalCapNumber && (
        <div className="absolute top-2 left-2 bg-orange-500 text-white text-xs font-bold px-2 py-1 rounded-full">
          was #{originalCapNumber}
        </div>
      )}
      
      {isSwitchedCap && switchedCapNumber && !temporaryCapNumber && (
        <div className="absolute top-2 left-2 bg-[#007AFF] text-white text-xs font-bold px-2 py-1 rounded-full">
          Cap #{switchedCapNumber}
        </div>
      )}
      
      {exclusionCount > 0 && (
        <div className={cn(
          "absolute top-2 right-2 text-xs font-bold px-2 py-1 rounded-lg",
          hasWarning && "bg-yellow-400 text-yellow-950",
          isFouledOut && "bg-red-500 text-white"
        )}>
          {isEjected ? "EJECTED" : isFouledOut ? "OUT" : `⚠️ ${exclusionCount}`}
        </div>
      )}
      
      <div className="text-2xl font-bold text-[#007AFF]">
        #{displayCapNumber}
      </div>
      <div className="text-sm font-semibold text-gray-900">
        {player.last_name || `Player #${player.jersey_number}`}
      </div>
      {stats && (
        <div className="text-xs text-gray-500">
          {player.is_goalie ? `${stats.saves || 0} saves` : `${stats.goals || 0} goals`}
        </div>
      )}
      {player.is_goalie && (
        <div className="text-xs font-medium text-[#007AFF]">GK</div>
      )}
      </Card>
    </div>
  );
}
