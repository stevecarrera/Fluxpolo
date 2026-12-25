-- Complete rollback: Remove all authentication and restore original permissive RLS
-- Fixed order: Drop policies BEFORE functions

-- Drop all strict RLS policies first (before dropping functions they depend on)
DROP POLICY IF EXISTS "Team members can view their team's games" ON public.games;
DROP POLICY IF EXISTS "Team members can create games" ON public.games;
DROP POLICY IF EXISTS "Team members can update games" ON public.games;
DROP POLICY IF EXISTS "Team members can delete games" ON public.games;

DROP POLICY IF EXISTS "Team members can view their team's players" ON public.players;
DROP POLICY IF EXISTS "Team members can create players" ON public.players;
DROP POLICY IF EXISTS "Team members can update players" ON public.players;
DROP POLICY IF EXISTS "Team members can delete players" ON public.players;

DROP POLICY IF EXISTS "Users can view teams they are members of" ON public.teams;
DROP POLICY IF EXISTS "Team members can update their teams" ON public.teams;
DROP POLICY IF EXISTS "Team owners can delete their teams" ON public.teams;
DROP POLICY IF EXISTS "Authenticated users can create teams (temp diagnostic)" ON public.teams;

DROP POLICY IF EXISTS "Team members can view stat_events" ON public.stat_events;
DROP POLICY IF EXISTS "Team members can create stat_events" ON public.stat_events;
DROP POLICY IF EXISTS "Team members can update stat_events" ON public.stat_events;
DROP POLICY IF EXISTS "Team members can delete stat_events" ON public.stat_events;

DROP POLICY IF EXISTS "Team members can view periods" ON public.periods;
DROP POLICY IF EXISTS "Team members can create periods" ON public.periods;
DROP POLICY IF EXISTS "Team members can update periods" ON public.periods;
DROP POLICY IF EXISTS "Team members can delete periods" ON public.periods;

DROP POLICY IF EXISTS "Team members can view period_scores" ON public.period_scores;
DROP POLICY IF EXISTS "Team members can create period_scores" ON public.period_scores;
DROP POLICY IF EXISTS "Team members can update period_scores" ON public.period_scores;
DROP POLICY IF EXISTS "Team members can delete period_scores" ON public.period_scores;

DROP POLICY IF EXISTS "Users can check if their email is allowlisted" ON public.allowlist;
DROP POLICY IF EXISTS "Users can read their own roles" ON public.user_roles;
DROP POLICY IF EXISTS "Users can view team members for their teams" ON public.team_members;
DROP POLICY IF EXISTS "Team owners can insert team members" ON public.team_members;
DROP POLICY IF EXISTS "Team owners can delete team members" ON public.team_members;
DROP POLICY IF EXISTS "Allow initial owner insertion during team creation" ON public.team_members;

-- Now drop triggers
DROP TRIGGER IF EXISTS on_team_created ON public.teams;
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- Now drop functions (after policies that depend on them are gone)
DROP FUNCTION IF EXISTS public.handle_new_team_created();
DROP FUNCTION IF EXISTS public.handle_new_user_signup();
DROP FUNCTION IF EXISTS public.is_team_member(uuid, uuid);
DROP FUNCTION IF EXISTS public.has_role(uuid, app_role);

-- Drop auth tables
DROP TABLE IF EXISTS public.team_members CASCADE;
DROP TABLE IF EXISTS public.user_roles CASCADE;
DROP TABLE IF EXISTS public.allowlist CASCADE;

-- Drop enum
DROP TYPE IF EXISTS public.app_role CASCADE;

-- Remove user_id from teams table
ALTER TABLE public.teams DROP COLUMN IF EXISTS user_id;

-- Restore original permissive RLS policies
CREATE POLICY "Allow all operations" ON public.teams FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all operations" ON public.players FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all operations" ON public.games FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all operations" ON public.stat_events FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all operations" ON public.periods FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all operations" ON public.period_scores FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all operations" ON public.opponents FOR ALL USING (true) WITH CHECK (true);