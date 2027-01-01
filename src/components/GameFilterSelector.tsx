import { useState, useMemo, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Filter } from "lucide-react";
import type { DbGame } from "@/types/database";
import { parseLocalDate } from "@/lib/dateUtils";

interface GameFilterSelectorProps {
  games: DbGame[];
  selectedGameIds: string[];
  onSelectionChange: (gameIds: string[]) => void;
}

export function GameFilterSelector({ games, selectedGameIds, onSelectionChange }: GameFilterSelectorProps) {
  const [selectedGameTypes, setSelectedGameTypes] = useState<string[]>(['league', 'tournament', 'playoff', 'regular_season']);

  // Filter and sort games by date
  const filteredGames = useMemo(() => {
    return games
      .filter(game => selectedGameTypes.includes(game.game_type || 'league'))
      .sort((a, b) => parseLocalDate(a.date).getTime() - parseLocalDate(b.date).getTime());
  }, [games, selectedGameTypes]);

  // When game types change, remove any selected games that are no longer in filtered list
  useEffect(() => {
    const filteredGameIds = new Set(filteredGames.map(g => g.id));
    const validSelectedIds = selectedGameIds.filter(id => filteredGameIds.has(id));
    
    // Only update if there are games to remove
    if (validSelectedIds.length !== selectedGameIds.length) {
      onSelectionChange(validSelectedIds);
    }
  }, [filteredGames, selectedGameIds, onSelectionChange]);

  const getGameTypeLabel = (type?: string) => {
    const labels = {
      league: "League",
      tournament: "Tournament",
      playoff: "Playoff",
      regular_season: "Regular Season"
    };
    return labels[type as keyof typeof labels] || "League";
  };

  const toggleGameType = (type: string) => {
    setSelectedGameTypes(prev => 
      prev.includes(type) 
        ? prev.filter(t => t !== type)
        : [...prev, type]
    );
  };

  const toggleGame = (gameId: string) => {
    onSelectionChange(
      selectedGameIds.includes(gameId)
        ? selectedGameIds.filter(id => id !== gameId)
        : [...selectedGameIds, gameId]
    );
  };

  const handleSelectAll = () => {
    onSelectionChange(filteredGames.map(g => g.id));
  };

  const handleClearAll = () => {
    onSelectionChange([]);
  };

  return (
    <Card className="p-4 space-y-4">
      <div className="flex items-center gap-2">
        <Filter className="h-5 w-5" />
        <h3 className="font-semibold">Filter Games</h3>
        <span className="text-sm text-muted-foreground ml-auto">
          {selectedGameIds.length} of {filteredGames.length} selected
        </span>
      </div>

      {/* Game Type Filter */}
      <div className="space-y-2">
        <label className="text-sm font-medium">Game Type</label>
        <div className="flex gap-2 flex-wrap">
          {['league', 'tournament', 'playoff', 'regular_season'].map(type => (
            <Badge
              key={type}
              variant={selectedGameTypes.includes(type) ? 'default' : 'outline'}
              className="cursor-pointer hover:opacity-80 transition-opacity"
              onClick={() => toggleGameType(type)}
            >
              {getGameTypeLabel(type)}
            </Badge>
          ))}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={handleSelectAll}>
          Select All
        </Button>
        <Button variant="outline" size="sm" onClick={handleClearAll}>
          Clear All
        </Button>
      </div>

      {/* Horizontal Game Chips */}
      <div className="space-y-2">
        <label className="text-sm font-medium">Select Games</label>
        <div className="flex flex-wrap gap-2 max-h-96 overflow-y-auto p-2 border rounded-lg bg-muted/20">
          {filteredGames.map(game => {
            const isSelected = selectedGameIds.includes(game.id);
            const gameDate = parseLocalDate(game.date).toLocaleDateString('en-US', {
              month: 'short', 
              day: 'numeric' 
            });
            
            return (
              <Badge
                key={game.id}
                variant={isSelected ? 'default' : 'outline'}
                className="cursor-pointer px-3 py-2 text-sm hover:opacity-80 transition-opacity"
                onClick={() => toggleGame(game.id)}
              >
                <span className="font-medium">{game.opponent}</span>
                <span className="mx-1.5">•</span>
                <span className="text-xs opacity-90">{gameDate}</span>
                {game.game_type && game.game_type !== 'league' && (
                  <>
                    <span className="mx-1.5">•</span>
                    <span className="text-xs font-semibold uppercase opacity-75">
                      {game.game_type === 'regular_season' ? 'RS' : game.game_type.charAt(0)}
                    </span>
                  </>
                )}
              </Badge>
            );
          })}
        </div>
      </div>

      {filteredGames.length === 0 && (
        <div className="text-center text-sm text-muted-foreground py-4">
          No games match the selected filters
        </div>
      )}
    </Card>
  );
}
