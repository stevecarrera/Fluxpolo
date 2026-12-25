-- Phase 2: Secure Opponents Table with Team Access Control (Fixed)

-- Step 1: Add team_id column to opponents (nullable initially)
ALTER TABLE opponents ADD COLUMN team_id uuid REFERENCES teams(id) ON DELETE CASCADE;

-- Step 2: Set team_id for existing opponents based on games
UPDATE opponents o
SET team_id = (
  SELECT g.team_id 
  FROM games g 
  WHERE g.opponent = o.name 
  LIMIT 1
)
WHERE EXISTS (SELECT 1 FROM games g WHERE g.opponent = o.name);

-- Step 3: For orphaned opponents (no games), assign to first available team or delete
-- Delete opponents that have no games associated and no team
DELETE FROM opponents WHERE team_id IS NULL;

-- Step 4: Now make team_id NOT NULL (all remaining opponents have team_id)
ALTER TABLE opponents ALTER COLUMN team_id SET NOT NULL;

-- Step 5: Drop existing permissive policies
DROP POLICY IF EXISTS "Authenticated users can view opponents" ON opponents;
DROP POLICY IF EXISTS "Authenticated users can create opponents" ON opponents;
DROP POLICY IF EXISTS "Authenticated users can update opponents" ON opponents;
DROP POLICY IF EXISTS "Authenticated users can delete opponents" ON opponents;

-- Step 6: Add team-scoped RLS policies
CREATE POLICY "Users can view opponents from accessible teams"
ON opponents FOR SELECT
USING (has_team_access(auth.uid(), team_id));

CREATE POLICY "Users can insert opponents to accessible teams"
ON opponents FOR INSERT
WITH CHECK (has_team_access(auth.uid(), team_id));

CREATE POLICY "Users can update opponents from accessible teams"
ON opponents FOR UPDATE
USING (has_team_access(auth.uid(), team_id));

CREATE POLICY "Users can delete opponents from accessible teams"
ON opponents FOR DELETE
USING (has_team_access(auth.uid(), team_id));