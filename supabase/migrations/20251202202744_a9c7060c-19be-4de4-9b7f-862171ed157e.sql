-- Create is_admin function
CREATE OR REPLACE FUNCTION public.is_admin(check_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM user_roles
    WHERE user_id = check_user_id
      AND role = 'admin'
  );
$$;

-- Allow admins to view all season pass applications
CREATE POLICY "Admins can view season pass applications"
ON season_pass_applications
FOR SELECT
USING (is_admin(auth.uid()));

-- Allow admins to update application status
CREATE POLICY "Admins can update season pass applications"
ON season_pass_applications
FOR UPDATE
USING (is_admin(auth.uid()));