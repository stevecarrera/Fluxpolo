-- Step 1: Drop dependent policies on team_invitations
DROP POLICY IF EXISTS "Users can view invitations sent to them" ON team_invitations;
DROP POLICY IF EXISTS "Invitees can update invitation status" ON team_invitations;

-- Step 2: Recreate policies to use auth.email() instead of profiles.email
CREATE POLICY "Users can view invitations sent to them" 
ON team_invitations 
FOR SELECT 
USING (email = auth.email());

CREATE POLICY "Invitees can update invitation status" 
ON team_invitations 
FOR UPDATE 
USING (email = auth.email());

-- Step 3: Remove email column from profiles table
ALTER TABLE profiles DROP COLUMN email;

-- Step 4: Update the handle_new_user function to not insert email
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO profiles (id)
  VALUES (new.id);
  RETURN new;
END;
$function$;