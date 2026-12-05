-- Migration: Matches are saved in one go, games close when their match ends,
-- and players who played still owe until they are marked paid
-- Timestamp: 2026-12-05 15:00:00

-- 1. Save a match, its teams and players in one transaction -------------
-- Runs as the caller, so the usual sessions/teams RLS applies. p_teams is a
-- JSON array of arrays of player ids: Team A, Team B, Team C...
CREATE OR REPLACE FUNCTION public.create_match(
  p_location TEXT,
  p_mode TEXT,
  p_date TIMESTAMPTZ,
  p_teams JSONB,
  p_game_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_session_id UUID;
  v_team_id UUID;
  v_idx INTEGER := 0;
  v_team JSONB;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in to create a match.';
  END IF;
  IF jsonb_typeof(p_teams) <> 'array' OR jsonb_array_length(p_teams) < 2 THEN
    RAISE EXCEPTION 'A match needs at least two teams.';
  END IF;

  INSERT INTO public.sessions (location, mode, status, date, game_id)
  VALUES (p_location, p_mode::session_mode, 'SCHEDULED', p_date, p_game_id)
  RETURNING id INTO v_session_id;

  FOR v_team IN SELECT value FROM jsonb_array_elements(p_teams)
  LOOP
    INSERT INTO public.teams (session_id, name)
    VALUES (v_session_id, 'Team ' || chr(65 + v_idx))
    RETURNING id INTO v_team_id;

    INSERT INTO public.team_players (team_id, player_id)
    SELECT v_team_id, (pid #>> '{}')::uuid
    FROM jsonb_array_elements(v_team) pid;

    v_idx := v_idx + 1;
  END LOOP;

  RETURN v_session_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_match(TEXT, TEXT, TIMESTAMPTZ, JSONB, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_match(TEXT, TEXT, TIMESTAMPTZ, JSONB, UUID) TO authenticated;

-- 2. Who played a game: everyone on a team in its match ------------------
CREATE OR REPLACE FUNCTION public.game_played_user_ids(p_game_id UUID)
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(DISTINCT tp.player_id), '{}'::UUID[])
  FROM public.sessions s
  JOIN public.teams t ON t.session_id = s.id
  JOIN public.team_players tp ON tp.team_id = t.id
  WHERE s.game_id = p_game_id;
$$;

-- 3. A game is finished when its match is ----------------------------------
CREATE OR REPLACE FUNCTION public.close_game_when_match_ends()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.game_id IS NOT NULL
     AND NEW.status = 'COMPLETED'
     AND OLD.status IS DISTINCT FROM 'COMPLETED' THEN
    UPDATE public.games
    SET status = 'COMPLETED', updated_at = NOW()
    WHERE id = NEW.game_id AND status NOT IN ('COMPLETED', 'CANCELLED');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS close_game_when_match_ends ON public.sessions;
CREATE TRIGGER close_game_when_match_ends
  AFTER UPDATE OF status ON public.sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.close_game_when_match_ends();

-- Games whose match already finished
UPDATE public.games g
SET status = 'COMPLETED', updated_at = NOW()
FROM public.sessions s
WHERE s.game_id = g.id
  AND s.status = 'COMPLETED'
  AND g.status NOT IN ('COMPLETED', 'CANCELLED');

-- 4. Anyone who played can pay, and be marked paid, after the game ---------
CREATE OR REPLACE FUNCTION public.submit_game_payment(
  p_game_id UUID,
  p_method TEXT,
  p_recipient_profile_id UUID DEFAULT NULL,
  p_utr TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_game public.games%ROWTYPE;
  v_reg public.game_registrations%ROWTYPE;
  v_target_status TEXT;
  v_payment_id UUID;
  v_squad_before UUID[];
  v_squad_after UUID[];
  v_in_squad BOOLEAN;
  v_unpaid_in_squad INTEGER;
  v_bumped UUID[] := '{}'::UUID[];
  v_played BOOLEAN;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to submit payment';
  END IF;

  IF p_method NOT IN ('UPI', 'CASH', 'LATER') THEN
    RAISE EXCEPTION 'Invalid payment method. Must be UPI, CASH, or LATER.';
  END IF;

  -- Lock the game row so concurrent waitlist payers are ordered
  SELECT * INTO v_game FROM public.games WHERE id = p_game_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Game not found';
  END IF;

  -- Played in the game's match: owes for it, IN or not, even after it ended
  v_played := v_user_id = ANY (public.game_played_user_ids(p_game_id));

  -- Check player registration
  SELECT * INTO v_reg FROM public.game_registrations WHERE game_id = p_game_id AND user_id = v_user_id;
  IF NOT v_played AND (NOT FOUND OR v_reg.response <> 'IN') THEN
    RAISE EXCEPTION 'You must be registered IN for this game to submit payment.';
  END IF;

  v_squad_before := public.game_squad_user_ids(p_game_id);
  v_in_squad := v_played OR v_user_id = ANY (v_squad_before);

  IF NOT v_in_squad THEN
    IF v_game.payment_opened_at IS NULL THEN
      RAISE EXCEPTION 'Payment opens once 10 players are IN.';
    END IF;
    IF p_method <> 'UPI' THEN
      RAISE EXCEPTION 'Waiting list players can only pay by UPI to move into the squad.';
    END IF;

    SELECT COUNT(*) INTO v_unpaid_in_squad
    FROM unnest(v_squad_before) s(uid)
    LEFT JOIN public.game_payments p ON p.game_id = p_game_id AND p.user_id = s.uid
    WHERE COALESCE(p.status, '') NOT IN ('VERIFIED', 'AWAITING_VERIFICATION');

    IF v_unpaid_in_squad = 0 THEN
      RAISE EXCEPTION 'Every squad spot is already paid. Payment unlocks if a spot opens.';
    END IF;
  END IF;

  -- Determine initial status based on method
  IF p_method = 'UPI' THEN
    v_target_status := 'AWAITING_VERIFICATION';
  ELSE -- CASH or LATER: nothing paid yet, so it stays due
    v_target_status := 'PENDING';
  END IF;

  -- Upsert payment claim
  INSERT INTO public.game_payments (
    game_id, user_id, amount, method, recipient_profile_id, utr, status, updated_at
  ) VALUES (
    p_game_id, v_user_id, v_game.amount_per_player, p_method, p_recipient_profile_id, NULLIF(TRIM(p_utr), ''), v_target_status, NOW()
  )
  ON CONFLICT (game_id, user_id) DO UPDATE
  SET amount = EXCLUDED.amount,
      method = EXCLUDED.method,
      recipient_profile_id = EXCLUDED.recipient_profile_id,
      utr = EXCLUDED.utr,
      status = EXCLUDED.status,
      rejection_reason = NULL,
      updated_at = NOW()
  RETURNING id INTO v_payment_id;

  -- Who dropped out of the squad because of this payment
  v_squad_after := public.game_squad_user_ids(p_game_id);
  SELECT COALESCE(array_agg(u), '{}'::UUID[]) INTO v_bumped
  FROM unnest(v_squad_before) u
  WHERE u <> ALL (v_squad_after) AND u <> v_user_id;

  -- Log to audit
  INSERT INTO public.payment_audit_logs (payment_id, game_id, action, performed_by, details)
  VALUES (
    v_payment_id,
    p_game_id,
    'SUBMIT_CLAIM',
    v_user_id,
    jsonb_build_object(
      'method', p_method,
      'utr', p_utr,
      'status', v_target_status,
      'from_waitlist', NOT v_in_squad,
      'bumped_user_ids', to_jsonb(v_bumped)
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'payment_id', v_payment_id,
    'status', v_target_status,
    'joined_squad', (NOT v_in_squad) AND v_user_id = ANY (v_squad_after),
    'bumped_user_ids', to_jsonb(v_bumped)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_payment_status(
  p_game_id UUID,
  p_user_id UUID,
  p_choice TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID := auth.uid();
  v_game public.games%ROWTYPE;
  v_old public.game_payments%ROWTYPE;
  v_had_payment BOOLEAN;
  v_method TEXT;
  v_status TEXT;
  v_payment_id UUID;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can change payment status.';
  END IF;

  IF p_choice NOT IN ('PAID_UPI', 'PAID_CASH', 'CASH_DUE', 'PAY_LATER', 'NOT_PAID') THEN
    RAISE EXCEPTION 'Invalid payment status choice.';
  END IF;

  SELECT * INTO v_game FROM public.games WHERE id = p_game_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Game not found';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.game_registrations
    WHERE game_id = p_game_id AND user_id = p_user_id AND response = 'IN'
  ) AND NOT (p_user_id = ANY (public.game_played_user_ids(p_game_id))) THEN
    RAISE EXCEPTION 'That player is not IN for this game.';
  END IF;

  SELECT * INTO v_old FROM public.game_payments WHERE game_id = p_game_id AND user_id = p_user_id;
  v_had_payment := FOUND;

  IF p_choice = 'NOT_PAID' THEN
    IF v_had_payment THEN
      DELETE FROM public.game_payments WHERE id = v_old.id;
    END IF;

    INSERT INTO public.payment_audit_logs (payment_id, game_id, action, performed_by, details)
    VALUES (NULL, p_game_id, 'ADMIN_SET_STATUS', v_admin_id,
            jsonb_build_object('user_id', p_user_id, 'choice', p_choice,
                               'previous_status', v_old.status, 'previous_method', v_old.method));

    RETURN jsonb_build_object('success', true, 'payment_id', NULL, 'status', NULL);
  END IF;

  v_method := CASE p_choice WHEN 'PAID_UPI' THEN 'UPI' WHEN 'PAY_LATER' THEN 'LATER' ELSE 'CASH' END;
  v_status := CASE WHEN p_choice IN ('PAID_UPI', 'PAID_CASH') THEN 'VERIFIED' ELSE 'PENDING' END;

  INSERT INTO public.game_payments (
    game_id, user_id, amount, method, status, verified_by, verified_at, updated_at
  ) VALUES (
    p_game_id, p_user_id, v_game.amount_per_player, v_method, v_status,
    CASE WHEN v_status = 'VERIFIED' THEN v_admin_id END,
    CASE WHEN v_status = 'VERIFIED' THEN NOW() END,
    NOW()
  )
  ON CONFLICT (game_id, user_id) DO UPDATE
  SET method = EXCLUDED.method,
      status = EXCLUDED.status,
      verified_by = EXCLUDED.verified_by,
      verified_at = EXCLUDED.verified_at,
      rejection_reason = NULL,
      refund_from_status = NULL,
      updated_at = NOW()
  RETURNING id INTO v_payment_id;

  INSERT INTO public.payment_audit_logs (payment_id, game_id, action, performed_by, details)
  VALUES (v_payment_id, p_game_id, 'ADMIN_SET_STATUS', v_admin_id,
          jsonb_build_object('user_id', p_user_id, 'choice', p_choice,
                             'previous_status', v_old.status, 'previous_method', v_old.method,
                             'new_status', v_status, 'new_method', v_method));

  RETURN jsonb_build_object('success', true, 'payment_id', v_payment_id, 'status', v_status);
END;
$$;

-- 5. Finished games someone still owes for ---------------------------------
-- Players see their own; admins see everyone's. Owing = played in the match
-- and not marked paid (a UPI claim waiting for the admin still counts).
CREATE OR REPLACE FUNCTION public.get_unpaid_finished_games()
RETURNS TABLE (
  game_id UUID,
  game_date DATE,
  location TEXT,
  amount NUMERIC,
  user_id UUID,
  username TEXT,
  status TEXT,
  method TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT g.id, g.game_date, g.location, g.amount_per_player::NUMERIC,
         pl.uid, pr.username, p.status, p.method
  FROM public.games g
  CROSS JOIN LATERAL unnest(public.game_played_user_ids(g.id)) pl(uid)
  LEFT JOIN public.game_payments p ON p.game_id = g.id AND p.user_id = pl.uid
  LEFT JOIN public.profiles pr ON pr.id = pl.uid
  WHERE g.status = 'COMPLETED'
    AND COALESCE(p.status, '') NOT IN ('VERIFIED', 'REFUND_PENDING', 'REFUNDED')
    AND (public.is_admin() OR pl.uid = auth.uid())
  ORDER BY g.game_date DESC, pr.username;
$$;

REVOKE ALL ON FUNCTION public.get_unpaid_finished_games() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_unpaid_finished_games() TO authenticated;
