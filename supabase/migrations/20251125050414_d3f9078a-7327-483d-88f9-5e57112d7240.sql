-- Drop the old global unique constraint on opponent name
ALTER TABLE opponents DROP CONSTRAINT IF EXISTS opponents_name_key;

-- Add composite unique constraint scoped to team_id and name
-- This allows different teams to have opponents with the same name
-- but prevents duplicate opponent names within the same team
ALTER TABLE opponents ADD CONSTRAINT opponents_team_name_unique 
  UNIQUE (team_id, name);