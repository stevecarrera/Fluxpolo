-- Clean up existing duplicate stat_events (keeping oldest)
DELETE FROM stat_events
WHERE id IN (
  SELECT id
  FROM (
    SELECT id,
           ROW_NUMBER() OVER (
             PARTITION BY game_id, player_id, period_id, stat_type, game_clock_seconds
             ORDER BY created_at ASC
           ) AS rn
    FROM stat_events
  ) t
  WHERE rn > 1
);

-- Clean up existing duplicate timeouts (keeping oldest)
DELETE FROM timeouts
WHERE id IN (
  SELECT id
  FROM (
    SELECT id,
           ROW_NUMBER() OVER (
             PARTITION BY game_id, period_id, team_type, timeout_type, game_clock_seconds
             ORDER BY created_at ASC
           ) AS rn
    FROM timeouts
  ) t
  WHERE rn > 1
);