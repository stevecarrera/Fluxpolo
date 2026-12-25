-- Add INSERT policy to user_roles table
-- This allows users to create their own role assignments during team creation and migration
CREATE POLICY "Users can insert own roles"
ON public.user_roles
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);