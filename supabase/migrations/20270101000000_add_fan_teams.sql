-- Migration: favourite club and country on profiles, shown on the player card (display only).
-- Saved through set_fan_teams, which only ever writes the caller's own row.
-- player_stats and update_profile_data are deliberately left unchanged.

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS club_team TEXT CHECK (char_length(club_team) <= 30),
  ADD COLUMN IF NOT EXISTS country_team TEXT CHECK (char_length(country_team) <= 30);

CREATE OR REPLACE FUNCTION set_fan_teams(p_club TEXT, p_country TEXT)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;
  UPDATE profiles SET club_team = p_club, country_team = p_country WHERE id = auth.uid();
END;
$$;

REVOKE ALL ON FUNCTION set_fan_teams(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_fan_teams(TEXT, TEXT) TO authenticated;
