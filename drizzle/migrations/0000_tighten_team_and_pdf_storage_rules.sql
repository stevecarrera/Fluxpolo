-- Teams are created only through create_team_with_owner(), which validates input and assigns the owner.
DROP POLICY IF EXISTS "Authenticated users can create teams" ON public.teams;

-- Game PDFs are written and shared only by backend functions (service role + signed links).
DROP POLICY IF EXISTS "Authenticated users can read game PDFs" ON storage.objects;
DROP POLICY IF EXISTS "Service role can insert game PDFs" ON storage.objects;