-- Step 1: Create role enum for team creators
CREATE TYPE public.app_role AS ENUM ('coach');

-- Step 2: Create allowlist table (emails that can create teams)
CREATE TABLE public.allowlist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Step 3: Create user_roles table (tracks who can create teams)
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  UNIQUE(user_id, role)
);

-- Step 4: Create team_members table (links users to teams)
CREATE TABLE public.team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID REFERENCES public.teams(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'coach')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  UNIQUE(team_id, user_id)
);

-- Step 5: Add user_id to teams table (tracks owner)
ALTER TABLE public.teams ADD COLUMN user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

-- Step 6: Enable RLS on new tables
ALTER TABLE public.allowlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;

-- Step 7: Create security definer function to check user roles
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

-- Step 8: Create security definer function to check team membership
CREATE OR REPLACE FUNCTION public.is_team_member(_user_id uuid, _team_id uuid)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.team_members
    WHERE user_id = _user_id
      AND team_id = _team_id
  )
$$;

-- Step 9: Drop existing permissive RLS policies
DROP POLICY IF EXISTS "Allow all operations on teams" ON public.teams;
DROP POLICY IF EXISTS "Allow all operations on players" ON public.players;
DROP POLICY IF EXISTS "Allow all operations on games" ON public.games;
DROP POLICY IF EXISTS "Allow all operations on periods" ON public.periods;
DROP POLICY IF EXISTS "Allow all operations on stat_events" ON public.stat_events;
DROP POLICY IF EXISTS "Allow all operations on period_scores" ON public.period_scores;
DROP POLICY IF EXISTS "Allow all operations on opponents" ON public.opponents;

-- Step 10: RLS policies for allowlist
CREATE POLICY "Users can check if their email is allowlisted"
  ON public.allowlist FOR SELECT TO authenticated
  USING (true);

-- Step 11: RLS policies for user_roles
CREATE POLICY "Users can read their own roles"
  ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Step 12: RLS policies for team_members
CREATE POLICY "Users can view team members for their teams"
  ON public.team_members FOR SELECT TO authenticated
  USING (is_team_member(auth.uid(), team_id));

CREATE POLICY "Team owners can insert team members"
  ON public.team_members FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.team_members tm
      WHERE tm.team_id = team_members.team_id
        AND tm.user_id = auth.uid()
        AND tm.role = 'owner'
    )
    AND (SELECT COUNT(*) FROM public.team_members WHERE team_id = team_members.team_id) < 2
  );

CREATE POLICY "Team owners can delete team members"
  ON public.team_members FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.team_members tm
      WHERE tm.team_id = team_members.team_id
        AND tm.user_id = auth.uid()
        AND tm.role = 'owner'
    )
    AND role != 'owner'
  );

-- Step 13: RLS policies for teams
CREATE POLICY "Users with coach role can create teams"
  ON public.teams FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'coach'));

CREATE POLICY "Users can view teams they are members of"
  ON public.teams FOR SELECT TO authenticated
  USING (is_team_member(auth.uid(), id));

CREATE POLICY "Team members can update their teams"
  ON public.teams FOR UPDATE TO authenticated
  USING (is_team_member(auth.uid(), id));

CREATE POLICY "Team owners can delete their teams"
  ON public.teams FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.team_members
      WHERE team_id = teams.id
        AND user_id = auth.uid()
        AND role = 'owner'
    )
  );

-- Step 14: RLS policies for players
CREATE POLICY "Team members can view their team's players"
  ON public.players FOR SELECT TO authenticated
  USING (is_team_member(auth.uid(), team_id));

CREATE POLICY "Team members can create players"
  ON public.players FOR INSERT TO authenticated
  WITH CHECK (is_team_member(auth.uid(), team_id));

CREATE POLICY "Team members can update players"
  ON public.players FOR UPDATE TO authenticated
  USING (is_team_member(auth.uid(), team_id));

CREATE POLICY "Team members can delete players"
  ON public.players FOR DELETE TO authenticated
  USING (is_team_member(auth.uid(), team_id));

-- Step 15: RLS policies for games
CREATE POLICY "Team members can view their team's games"
  ON public.games FOR SELECT TO authenticated
  USING (is_team_member(auth.uid(), team_id));

CREATE POLICY "Team members can create games"
  ON public.games FOR INSERT TO authenticated
  WITH CHECK (is_team_member(auth.uid(), team_id));

CREATE POLICY "Team members can update games"
  ON public.games FOR UPDATE TO authenticated
  USING (is_team_member(auth.uid(), team_id));

CREATE POLICY "Team members can delete games"
  ON public.games FOR DELETE TO authenticated
  USING (is_team_member(auth.uid(), team_id));

-- Step 16: RLS policies for periods
CREATE POLICY "Team members can view periods"
  ON public.periods FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.games
      WHERE games.id = periods.game_id
        AND is_team_member(auth.uid(), games.team_id)
    )
  );

CREATE POLICY "Team members can create periods"
  ON public.periods FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.games
      WHERE games.id = periods.game_id
        AND is_team_member(auth.uid(), games.team_id)
    )
  );

CREATE POLICY "Team members can update periods"
  ON public.periods FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.games
      WHERE games.id = periods.game_id
        AND is_team_member(auth.uid(), games.team_id)
    )
  );

CREATE POLICY "Team members can delete periods"
  ON public.periods FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.games
      WHERE games.id = periods.game_id
        AND is_team_member(auth.uid(), games.team_id)
    )
  );

-- Step 17: RLS policies for stat_events
CREATE POLICY "Team members can view stat_events"
  ON public.stat_events FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.games
      WHERE games.id = stat_events.game_id
        AND is_team_member(auth.uid(), games.team_id)
    )
  );

CREATE POLICY "Team members can create stat_events"
  ON public.stat_events FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.games
      WHERE games.id = stat_events.game_id
        AND is_team_member(auth.uid(), games.team_id)
    )
  );

CREATE POLICY "Team members can update stat_events"
  ON public.stat_events FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.games
      WHERE games.id = stat_events.game_id
        AND is_team_member(auth.uid(), games.team_id)
    )
  );

CREATE POLICY "Team members can delete stat_events"
  ON public.stat_events FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.games
      WHERE games.id = stat_events.game_id
        AND is_team_member(auth.uid(), games.team_id)
    )
  );

-- Step 18: RLS policies for period_scores
CREATE POLICY "Team members can view period_scores"
  ON public.period_scores FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.games
      WHERE games.id = period_scores.game_id
        AND is_team_member(auth.uid(), games.team_id)
    )
  );

CREATE POLICY "Team members can create period_scores"
  ON public.period_scores FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.games
      WHERE games.id = period_scores.game_id
        AND is_team_member(auth.uid(), games.team_id)
    )
  );

CREATE POLICY "Team members can update period_scores"
  ON public.period_scores FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.games
      WHERE games.id = period_scores.game_id
        AND is_team_member(auth.uid(), games.team_id)
    )
  );

CREATE POLICY "Team members can delete period_scores"
  ON public.period_scores FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.games
      WHERE games.id = period_scores.game_id
        AND is_team_member(auth.uid(), games.team_id)
    )
  );

-- Step 19: RLS policies for opponents (shared resource)
CREATE POLICY "Authenticated users can view opponents"
  ON public.opponents FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can create opponents"
  ON public.opponents FOR INSERT TO authenticated
  WITH CHECK (true);

CREATE POLICY "Authenticated users can update opponents"
  ON public.opponents FOR UPDATE TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can delete opponents"
  ON public.opponents FOR DELETE TO authenticated
  USING (true);

-- Allowlist seed removed from the open source copy (it held personal email addresses).

-- Step 21: Auto-assign 'coach' role when allowlisted user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user_signup()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.allowlist WHERE email = NEW.email) THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'coach');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user_signup();

-- Step 22: Auto-create team_members entry when team is created
CREATE OR REPLACE FUNCTION public.handle_new_team_created()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.user_id IS NULL THEN
    NEW.user_id := auth.uid();
  END IF;
  
  INSERT INTO public.team_members (team_id, user_id, role)
  VALUES (NEW.id, NEW.user_id, 'owner');
  
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_team_created
  BEFORE INSERT ON public.teams
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_team_created();