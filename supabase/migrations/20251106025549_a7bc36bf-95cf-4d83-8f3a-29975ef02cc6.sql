-- Drop and recreate view with correct stat mappings
DROP VIEW IF EXISTS vw_player_game_stats;

CREATE OR REPLACE VIEW vw_player_game_stats AS
SELECT 
  se.player_id,
  se.game_id,
  p.jersey_number,
  p.first_name,
  p.last_name,
  p.is_goalie,
  -- Field player stats
  COUNT(*) FILTER (WHERE se.stat_type = 'goal') as goals,
  COUNT(*) FILTER (WHERE se.stat_type = 'assist') as assists,
  COUNT(*) FILTER (WHERE se.stat_type = 'shot_on_goal') as shot_on_goal,
  COUNT(*) FILTER (WHERE se.stat_type = 'shot_miss') as shot_miss,
  COUNT(*) FILTER (WHERE se.stat_type = 'post_bar') as post_bar,
  COUNT(*) FILTER (WHERE se.stat_type = 'steal') as steals,
  COUNT(*) FILTER (WHERE se.stat_type = 'turnover') as turnovers,
  COUNT(*) FILTER (WHERE se.stat_type = 'off_turnover') as off_turnover,
  COUNT(*) FILTER (WHERE se.stat_type = 'field_block') as blocks,
  -- FIX: Change from 'ex_five_meter' to 'earned_exclusion'
  COUNT(*) FILTER (WHERE se.stat_type = 'earned_exclusion') as ex_five_meter,
  -- ADD: New column for five meters drawn
  COUNT(*) FILTER (WHERE se.stat_type = 'earned_five_meter') as earned_five_meter,
  COUNT(*) FILTER (WHERE se.stat_type = 'major_foul_against') as major_foul_against,
  COUNT(*) FILTER (WHERE se.stat_type = 'five_meter_taken_made') as five_meter_taken_made,
  COUNT(*) FILTER (WHERE se.stat_type = 'five_meter_taken_miss') as five_meter_taken_miss,
  COUNT(*) FILTER (WHERE se.stat_type = 'ejection_shot_made') as ejection_shot_made,
  COUNT(*) FILTER (WHERE se.stat_type = 'ejection_shot_miss') as ejection_shot_miss,
  COUNT(*) FILTER (WHERE se.stat_type = 'sprint_won') as sprint_won,
  COUNT(*) FILTER (WHERE se.stat_type = 'sprint_lost') as sprint_lost,
  -- ADD: 5v6 defense stats
  COUNT(*) FILTER (WHERE se.stat_type = 'five_on_six_field_block') as five_on_six_blocks,
  COUNT(*) FILTER (WHERE se.stat_type = 'five_on_six_steal') as five_on_six_steals,
  -- Goalie stats
  COUNT(*) FILTER (WHERE se.stat_type = 'save') as saves,
  COUNT(*) FILTER (WHERE se.stat_type = 'goal_against') as goals_against,
  COUNT(*) FILTER (WHERE se.stat_type = 'five_meter_save') as five_meter_save,
  COUNT(*) FILTER (WHERE se.stat_type = 'five_meter_against') as five_meter_against,
  COUNT(*) FILTER (WHERE se.stat_type = 'five_meter_goal_against') as five_meter_goal_against,
  COUNT(*) FILTER (WHERE se.stat_type = 'five_meter_miss') as five_meter_miss,
  COUNT(*) FILTER (WHERE se.stat_type = 'goalie_ex_five_meter') as goalie_ex_five_meter
FROM stat_events se
JOIN players p ON p.id = se.player_id
GROUP BY se.player_id, se.game_id, p.jersey_number, p.first_name, p.last_name, p.is_goalie;