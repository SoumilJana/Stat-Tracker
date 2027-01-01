-- Migration: only admins can change match data and seasons. Reading is unchanged.
-- create_match runs as the caller, so it is covered by these too.

BEGIN;

DO $$
DECLARE p RECORD;
BEGIN
  -- Every write policy on these tables goes: policies add up, so one loose one would undo the rest
  FOR p IN
    SELECT tablename, policyname FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('events', 'sessions', 'teams', 'team_players', 'seasons')
      AND cmd <> 'SELECT'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, p.tablename);
  END LOOP;
END;
$$;

CREATE POLICY "Admins insert events" ON public.events FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "Admins update events" ON public.events FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admins delete events" ON public.events FOR DELETE TO authenticated USING (public.is_admin());

CREATE POLICY "Admins insert sessions" ON public.sessions FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "Admins update sessions" ON public.sessions FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admins delete sessions" ON public.sessions FOR DELETE TO authenticated USING (public.is_admin());

CREATE POLICY "Admins insert teams" ON public.teams FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "Admins update teams" ON public.teams FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admins delete teams" ON public.teams FOR DELETE TO authenticated USING (public.is_admin());

CREATE POLICY "Admins insert team_players" ON public.team_players FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "Admins update team_players" ON public.team_players FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admins delete team_players" ON public.team_players FOR DELETE TO authenticated USING (public.is_admin());

CREATE POLICY "Admins insert seasons" ON public.seasons FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "Admins update seasons" ON public.seasons FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

COMMIT;
