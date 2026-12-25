-- Drop the existing BEFORE INSERT trigger
DROP TRIGGER IF EXISTS on_team_created ON teams;

-- Update the trigger function to handle AFTER INSERT properly
CREATE OR REPLACE FUNCTION public.handle_new_team_created()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- For AFTER INSERT triggers, we can't modify NEW
  -- If user_id is null, we'll use the current user
  INSERT INTO public.team_members (team_id, user_id, role)
  VALUES (NEW.id, COALESCE(NEW.user_id, auth.uid()), 'owner');
  
  RETURN NEW;
END;
$function$;

-- Recreate the trigger as AFTER INSERT
CREATE TRIGGER on_team_created
  AFTER INSERT ON teams
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_team_created();