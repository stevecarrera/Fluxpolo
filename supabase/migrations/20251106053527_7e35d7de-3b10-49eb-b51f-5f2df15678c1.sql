-- Create function to sync period scores from stat events for a specific game
CREATE OR REPLACE FUNCTION sync_period_scores_for_game(game_uuid UUID)
RETURNS INTEGER AS $$
DECLARE
  period_rec RECORD;
  cumulative_team INTEGER := 0;
  cumulative_opp INTEGER := 0;
  period_team_goals INTEGER;
  period_opp_goals INTEGER;
  synced_count INTEGER := 0;
BEGIN
  -- Loop through each period for the game, ordered by period number
  FOR period_rec IN 
    SELECT id, period_number 
    FROM periods 
    WHERE game_id = game_uuid 
    ORDER BY period_number
  LOOP
    -- Count all goal types for team (goal, ejection_shot_made, five_meter_taken_made, direct_shot_made)
    SELECT COALESCE(COUNT(*), 0) INTO period_team_goals
    FROM stat_events
    WHERE game_id = game_uuid 
      AND period_id = period_rec.id
      AND stat_type IN ('goal', 'ejection_shot_made', 'five_meter_taken_made', 'direct_shot_made');
    
    -- Count opponent goals (goal_against)
    SELECT COALESCE(COUNT(*), 0) INTO period_opp_goals
    FROM stat_events
    WHERE game_id = game_uuid 
      AND period_id = period_rec.id
      AND stat_type = 'goal_against';
    
    -- Add to cumulative scores
    cumulative_team := cumulative_team + period_team_goals;
    cumulative_opp := cumulative_opp + period_opp_goals;
    
    -- Upsert into period_scores
    INSERT INTO period_scores (game_id, period_id, team_score, opponent_score)
    VALUES (game_uuid, period_rec.id, cumulative_team, cumulative_opp)
    ON CONFLICT (period_id) 
    DO UPDATE SET 
      team_score = EXCLUDED.team_score,
      opponent_score = EXCLUDED.opponent_score;
    
    synced_count := synced_count + 1;
  END LOOP;
  
  RETURN synced_count;
END;
$$ LANGUAGE plpgsql;

-- Create function to sync all completed games missing period_scores
CREATE OR REPLACE FUNCTION sync_all_completed_games_missing_scores()
RETURNS TABLE(game_id UUID, opponent TEXT, periods_synced INTEGER) AS $$
DECLARE
  game_rec RECORD;
  synced INTEGER;
BEGIN
  FOR game_rec IN 
    SELECT g.id, g.opponent
    FROM games g
    WHERE g.status = 'completed'
      AND EXISTS (
        SELECT 1 FROM periods p WHERE p.game_id = g.id
      )
      AND NOT EXISTS (
        SELECT 1 FROM period_scores ps WHERE ps.game_id = g.id
      )
  LOOP
    synced := sync_period_scores_for_game(game_rec.id);
    
    game_id := game_rec.id;
    opponent := game_rec.opponent;
    periods_synced := synced;
    
    RETURN NEXT;
  END LOOP;
  
  RETURN;
END;
$$ LANGUAGE plpgsql;

-- Run the sync for existing completed games
SELECT * FROM sync_all_completed_games_missing_scores();