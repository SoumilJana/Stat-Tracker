-- Migration: Remember which match was made from a game
-- Timestamp: 2026-12-05 12:00:00
--
-- "Convert to Game" on the Payments page builds a match (session) from the
-- game's squad. Nothing tied the two together, so the button stayed and the
-- same game could be turned into a match again. sessions.game_id links them;
-- one game makes at most one match.

ALTER TABLE public.sessions
  ADD COLUMN IF NOT EXISTS game_id UUID REFERENCES public.games(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS sessions_game_id_key
  ON public.sessions (game_id)
  WHERE game_id IS NOT NULL;
