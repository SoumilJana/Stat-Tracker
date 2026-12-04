-- Migration: The usual turf is Prime Turf Zone
-- Timestamp: 2026-12-04 13:00:00

ALTER TABLE public.games ALTER COLUMN location SET DEFAULT 'Prime Turf Zone';
ALTER TABLE public.game_schedule ALTER COLUMN location SET DEFAULT 'Prime Turf Zone';

-- Weekly auto-created games use the schedule's turf
UPDATE public.game_schedule SET location = 'Prime Turf Zone', updated_at = NOW()
WHERE location IS DISTINCT FROM 'Prime Turf Zone';
