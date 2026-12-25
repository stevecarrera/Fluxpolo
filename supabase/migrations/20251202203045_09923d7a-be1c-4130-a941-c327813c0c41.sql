-- Allow team_id to be nullable for global admin roles
ALTER TABLE user_roles ALTER COLUMN team_id DROP NOT NULL;

-- Update unique constraint to handle null team_id
ALTER TABLE user_roles DROP CONSTRAINT IF EXISTS user_roles_user_id_team_id_key;
CREATE UNIQUE INDEX user_roles_user_team_unique ON user_roles (user_id, COALESCE(team_id, '00000000-0000-0000-0000-000000000000'::uuid));