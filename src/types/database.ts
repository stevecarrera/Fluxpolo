// Database types - temporary until Supabase types regenerate
export interface DbTeam {
  id: string;
  name: string;
  season: string;
  level: string;
  created_at?: string;
}

export interface DbPlayer {
  id: string;
  team_id: string;
  jersey_number: string;
  first_name: string | null;
  last_name: string | null;
  is_goalie: boolean;
  active: boolean;
  created_at?: string;
}

export interface DbGame {
  id: string;
  team_id: string;
  opponent: string;
  date: string;
  location?: string;
  status?: string;
  game_type?: 'league' | 'tournament' | 'playoff' | 'regular_season';
  created_at?: string;
}

export interface DbPeriod {
  id: string;
  game_id: string;
  period_number: number;
  created_at?: string;
}

export interface DbStatEvent {
  id: string;
  game_id: string;
  period_id: string;
  player_id: string;
  stat_type: string;
  game_clock_seconds: number;
  created_at: string;
  value?: any;
}

export interface DbStatEventWithPlayer extends DbStatEvent {
  players: {
    jersey_number: string;
    last_name: string | null;
  };
  periods: {
    period_number: number;
  };
}

export interface DbPlayerSeasonTotals {
  player_id: string;
  team_id: string;
  games_played: number;
  goals: number;
  assists: number;
  steals: number;
  turnovers: number;
  blocks: number;
  saves: number;
  goals_against: number;
  goals_pg: number;
  assists_pg: number;
  steals_pg: number;
  saves_pg: number;
  shot_on_goal?: number;
  shot_miss?: number;
  post_bar?: number;
  off_turnover?: number;
  ex_drawn?: number;
  ex_against?: number;
  five_meter_drawn?: number;
  five_meter_taken_made?: number;
  five_meter_taken_miss?: number;
  five_meter_save?: number;
  five_meter_goal_against?: number;
  five_meter_miss?: number;
  five_meter_against?: number;
  sprint_won?: number;
  sprint_lost?: number;
  ejection_shot_made?: number;
  ejection_shot_miss?: number;
  direct_shot_made?: number;
  direct_shot_miss?: number;
  five_on_six_save?: number;
  five_on_six_goal_against?: number;
  five_on_six_blocks?: number;
  players?: {
    jersey_number: string;
    first_name: string | null;
    last_name: string | null;
    is_goalie: boolean;
  };
}

export interface DbOpponent {
  id: string;
  name: string;
  created_at?: string;
}

export interface DbPeriodScore {
  id: string;
  game_id: string;
  period_id: string;
  team_score: number;
  opponent_score: number;
  created_at?: string;
}

export interface DbTimeout {
  id: string;
  game_id: string;
  period_id: string;
  team_type: 'team' | 'opponent';
  timeout_type: 'full' | 'thirty_second';
  game_clock_seconds: number;
  created_at: string;
}

export interface DbGameCapOverride {
  id: string;
  game_id: string;
  player_id: string;
  original_jersey_number: string;
  temporary_jersey_number: string;
  created_at?: string;
}
