-- Create a function to atomically create a team and assign the owner role
-- This bypasses RLS by using SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.create_team_with_owner(
  team_name text,
  team_level text,
  team_season text,
  owner_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_team_id uuid;
  result json;
BEGIN
  -- Insert the team
  INSERT INTO teams (name, level, season)
  VALUES (team_name, team_level, team_season)
  RETURNING id INTO new_team_id;
  
  -- Insert the user role as owner
  INSERT INTO user_roles (user_id, team_id, role)
  VALUES (owner_id, new_team_id, 'owner');
  
  -- Return the complete team data
  SELECT json_build_object(
    'id', id,
    'name', name,
    'level', level,
    'season', season,
    'created_at', created_at
  ) INTO result
  FROM teams
  WHERE id = new_team_id;
  
  RETURN result;
END;
$$;