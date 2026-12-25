-- Create profiles table
CREATE TABLE profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile"
  ON profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id);

-- Create trigger to auto-create profile on signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO profiles (id, email)
  VALUES (new.id, new.email);
  RETURN new;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user();

-- Create app_role enum and user_roles table
CREATE TYPE app_role AS ENUM ('owner', 'collaborator');

CREATE TABLE user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  team_id uuid REFERENCES teams(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL DEFAULT 'collaborator',
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id, team_id)
);

ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own roles"
  ON user_roles FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Create security definer functions
CREATE OR REPLACE FUNCTION has_team_access(check_user_id uuid, check_team_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM user_roles
    WHERE user_id = check_user_id
      AND team_id = check_team_id
  );
$$;

CREATE OR REPLACE FUNCTION is_team_owner(check_user_id uuid, check_team_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM user_roles
    WHERE user_id = check_user_id
      AND team_id = check_team_id
      AND role = 'owner'
  );
$$;

-- Create team_invitations table
CREATE TABLE team_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid REFERENCES teams(id) ON DELETE CASCADE NOT NULL,
  invited_by uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  email text NOT NULL,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at timestamptz DEFAULT now(),
  expires_at timestamptz DEFAULT (now() + interval '7 days')
);

ALTER TABLE team_invitations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Team owners can create invitations"
  ON team_invitations FOR INSERT
  TO authenticated
  WITH CHECK (is_team_owner(auth.uid(), team_id));

CREATE POLICY "Team owners can view their invitations"
  ON team_invitations FOR SELECT
  TO authenticated
  USING (is_team_owner(auth.uid(), team_id));

CREATE POLICY "Users can view invitations sent to them"
  ON team_invitations FOR SELECT
  TO authenticated
  USING (email = (SELECT email FROM profiles WHERE id = auth.uid()));

CREATE POLICY "Invitees can update invitation status"
  ON team_invitations FOR UPDATE
  TO authenticated
  USING (email = (SELECT email FROM profiles WHERE id = auth.uid()));

-- Update RLS policies for teams table
DROP POLICY IF EXISTS "Allow all operations" ON teams;

CREATE POLICY "Users can view accessible teams"
  ON teams FOR SELECT
  TO authenticated
  USING (has_team_access(auth.uid(), id));

CREATE POLICY "Authenticated users can create teams"
  ON teams FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Team owners can update teams"
  ON teams FOR UPDATE
  TO authenticated
  USING (is_team_owner(auth.uid(), id));

CREATE POLICY "Team owners can delete teams"
  ON teams FOR DELETE
  TO authenticated
  USING (is_team_owner(auth.uid(), id));

-- Update RLS policies for players table
DROP POLICY IF EXISTS "Allow all operations" ON players;

CREATE POLICY "Users can view players from accessible teams"
  ON players FOR SELECT
  TO authenticated
  USING (has_team_access(auth.uid(), team_id));

CREATE POLICY "Users can insert players to accessible teams"
  ON players FOR INSERT
  TO authenticated
  WITH CHECK (has_team_access(auth.uid(), team_id));

CREATE POLICY "Users can update players from accessible teams"
  ON players FOR UPDATE
  TO authenticated
  USING (has_team_access(auth.uid(), team_id));

CREATE POLICY "Users can delete players from accessible teams"
  ON players FOR DELETE
  TO authenticated
  USING (has_team_access(auth.uid(), team_id));

-- Update RLS policies for games table
DROP POLICY IF EXISTS "Allow all operations" ON games;

CREATE POLICY "Users can view games from accessible teams"
  ON games FOR SELECT
  TO authenticated
  USING (has_team_access(auth.uid(), team_id));

CREATE POLICY "Users can insert games to accessible teams"
  ON games FOR INSERT
  TO authenticated
  WITH CHECK (has_team_access(auth.uid(), team_id));

CREATE POLICY "Users can update games from accessible teams"
  ON games FOR UPDATE
  TO authenticated
  USING (has_team_access(auth.uid(), team_id));

CREATE POLICY "Users can delete games from accessible teams"
  ON games FOR DELETE
  TO authenticated
  USING (has_team_access(auth.uid(), team_id));

-- Update RLS policies for periods table
DROP POLICY IF EXISTS "Allow all operations" ON periods;

CREATE POLICY "Users can view periods from accessible teams"
  ON periods FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM games
      WHERE games.id = periods.game_id
      AND has_team_access(auth.uid(), games.team_id)
    )
  );

CREATE POLICY "Users can insert periods to accessible teams"
  ON periods FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM games
      WHERE games.id = periods.game_id
      AND has_team_access(auth.uid(), games.team_id)
    )
  );

CREATE POLICY "Users can update periods from accessible teams"
  ON periods FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM games
      WHERE games.id = periods.game_id
      AND has_team_access(auth.uid(), games.team_id)
    )
  );

CREATE POLICY "Users can delete periods from accessible teams"
  ON periods FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM games
      WHERE games.id = periods.game_id
      AND has_team_access(auth.uid(), games.team_id)
    )
  );

-- Update RLS policies for stat_events table
DROP POLICY IF EXISTS "Allow all operations" ON stat_events;

CREATE POLICY "Users can view stat_events from accessible teams"
  ON stat_events FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM games
      WHERE games.id = stat_events.game_id
      AND has_team_access(auth.uid(), games.team_id)
    )
  );

CREATE POLICY "Users can insert stat_events to accessible teams"
  ON stat_events FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM games
      WHERE games.id = stat_events.game_id
      AND has_team_access(auth.uid(), games.team_id)
    )
  );

CREATE POLICY "Users can delete stat_events from accessible teams"
  ON stat_events FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM games
      WHERE games.id = stat_events.game_id
      AND has_team_access(auth.uid(), games.team_id)
    )
  );

-- Update RLS policies for period_scores table
DROP POLICY IF EXISTS "Allow all operations" ON period_scores;

CREATE POLICY "Users can view period_scores from accessible teams"
  ON period_scores FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM games
      WHERE games.id = period_scores.game_id
      AND has_team_access(auth.uid(), games.team_id)
    )
  );

CREATE POLICY "Users can insert period_scores to accessible teams"
  ON period_scores FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM games
      WHERE games.id = period_scores.game_id
      AND has_team_access(auth.uid(), games.team_id)
    )
  );

CREATE POLICY "Users can update period_scores from accessible teams"
  ON period_scores FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM games
      WHERE games.id = period_scores.game_id
      AND has_team_access(auth.uid(), games.team_id)
    )
  );

-- Update RLS policies for timeouts table
DROP POLICY IF EXISTS "Allow all operations" ON timeouts;

CREATE POLICY "Users can view timeouts from accessible teams"
  ON timeouts FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM games
      WHERE games.id = timeouts.game_id
      AND has_team_access(auth.uid(), games.team_id)
    )
  );

CREATE POLICY "Users can insert timeouts to accessible teams"
  ON timeouts FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM games
      WHERE games.id = timeouts.game_id
      AND has_team_access(auth.uid(), games.team_id)
    )
  );

CREATE POLICY "Users can delete timeouts from accessible teams"
  ON timeouts FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM games
      WHERE games.id = timeouts.game_id
      AND has_team_access(auth.uid(), games.team_id)
    )
  );

-- Update RLS policies for opponents table
DROP POLICY IF EXISTS "Allow all operations" ON opponents;
DROP POLICY IF EXISTS "Authenticated users can view opponents" ON opponents;
DROP POLICY IF EXISTS "Authenticated users can create opponents" ON opponents;
DROP POLICY IF EXISTS "Authenticated users can update opponents" ON opponents;
DROP POLICY IF EXISTS "Authenticated users can delete opponents" ON opponents;

CREATE POLICY "Authenticated users can view opponents"
  ON opponents FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can create opponents"
  ON opponents FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Authenticated users can update opponents"
  ON opponents FOR UPDATE
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can delete opponents"
  ON opponents FOR DELETE
  TO authenticated
  USING (true);