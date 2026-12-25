-- Make player names optional (nullable)
ALTER TABLE players 
ALTER COLUMN first_name DROP NOT NULL,
ALTER COLUMN last_name DROP NOT NULL;