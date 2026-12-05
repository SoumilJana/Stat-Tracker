-- Migration: Link matches made before sessions.game_id existed
-- Timestamp: 2026-12-05 13:00:00
--
-- A match made from a game is on the game's day. Link each game to the
-- earliest match on that day (India time), one match per game.

UPDATE public.sessions s
SET game_id = pick.game_id
FROM (
  SELECT DISTINCT ON (g.id) g.id AS game_id, se.id AS session_id
  FROM public.games g
  JOIN public.sessions se
    ON (se.date AT TIME ZONE 'Asia/Kolkata')::date = g.game_date
  WHERE se.game_id IS NULL
    AND NOT EXISTS (SELECT 1 FROM public.sessions x WHERE x.game_id = g.id)
  ORDER BY g.id, se.date
) pick
WHERE s.id = pick.session_id;
