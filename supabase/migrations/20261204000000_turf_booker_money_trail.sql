-- Migration: Turf booker, collector and money trail
-- Timestamp: 2026-12-04 00:00:00
-- Plan: docs/BOOKER_LEDGER_PLAN.md
--
--   * games.booked_by       who paid the turf advance to book the slot
--   * games.collector_id    who everyone pays (NULL = the booker)
--   * games.booking_advance the advance the booker paid the turf (default 80)
--   * The booker is always IN and marked paid: a game_payments row with
--     method 'BOOKER', status VERIFIED, amount = LEAST(advance, fee).
--     Their advance is their share. Only admin_set_game_roles may create,
--     change or remove that row (guard trigger below).
--   * game_payments.collected_by / paid_to_turf: who actually holds a payment.
--     NULL holder resolves to the UPI account owner, then the collector,
--     then the booker.
--   * game_money_moves: money handed between people, or paid to the turf.
--   * 15 players: the slot grows by 30 min and the turf cost by half (800 -> 1200).
--   * get_game_money_trail(): names and amounts for everyone (no UTRs).

-- 1. Columns -----------------------------------------------------------------
ALTER TABLE public.games
  ADD COLUMN IF NOT EXISTS booked_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS collector_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS booking_advance NUMERIC(10, 2) NOT NULL DEFAULT 80.00
    CHECK (booking_advance >= 0);

ALTER TABLE public.game_schedule
  ADD COLUMN IF NOT EXISTS default_booked_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS default_collector_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS booking_advance NUMERIC(10, 2) NOT NULL DEFAULT 80.00
    CHECK (booking_advance >= 0);

ALTER TABLE public.game_payments
  ADD COLUMN IF NOT EXISTS collected_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS paid_to_turf BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.game_payments DROP CONSTRAINT IF EXISTS game_payments_method_check;
ALTER TABLE public.game_payments
  ADD CONSTRAINT game_payments_method_check CHECK (method IN ('UPI', 'CASH', 'LATER', 'BOOKER'));

-- Link existing UPI accounts to a player when the name matches exactly one
-- player (e.g. 'Soumil Jana' -> Soumil), so UPI payments map to a person.
UPDATE public.payment_profiles pp
SET owner_user_id = m.id
FROM (
  SELECT pp2.id AS profile_id, MIN(pr.id::text)::uuid AS id
  FROM public.payment_profiles pp2
  JOIN public.profiles pr
    ON lower(pr.username) = lower(split_part(trim(pp2.display_name), ' ', 1))
  WHERE pp2.owner_user_id IS NULL
  GROUP BY pp2.id
  HAVING COUNT(*) = 1
) m
WHERE pp.id = m.profile_id;

-- 2. Money moves -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.game_money_moves (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  from_user UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  to_user UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  to_turf BOOLEAN NOT NULL DEFAULT false,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  note TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_money_move_target CHECK (to_turf OR to_user IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_game_money_moves_game_id ON public.game_money_moves(game_id);

ALTER TABLE public.game_money_moves ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Money moves viewable by admins" ON public.game_money_moves;
CREATE POLICY "Money moves viewable by admins"
  ON public.game_money_moves FOR SELECT TO authenticated
  USING (public.is_admin());
-- Writes only through the admin RPCs below (SECURITY DEFINER).

-- 3. Guard the booker's payment row -----------------------------------------
-- Dropping out / rejoining (VERIFIED <-> REFUND_PENDING) and fee settling
-- (amount) still work; anything else must go through admin_set_game_roles.
CREATE OR REPLACE FUNCTION public.guard_booker_payment()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_setting('stattracker.booker_change', true) = '1' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.method = 'BOOKER' THEN
      RAISE EXCEPTION 'This player booked the turf and is marked paid. Change the booker first.';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.method = 'BOOKER' THEN
      RAISE EXCEPTION 'Set the turf booker from the game''s booking settings.';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.method = 'BOOKER' AND (
       NEW.method <> 'BOOKER'
       OR NEW.status NOT IN ('VERIFIED', 'REFUND_PENDING')
     ) THEN
    RAISE EXCEPTION 'This player booked the turf and is marked paid. Change the booker first.';
  END IF;

  IF OLD.method <> 'BOOKER' AND NEW.method = 'BOOKER' THEN
    RAISE EXCEPTION 'Set the turf booker from the game''s booking settings.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_booker_payment ON public.game_payments;
CREATE TRIGGER trg_guard_booker_payment
  BEFORE INSERT OR UPDATE OR DELETE ON public.game_payments
  FOR EACH ROW EXECUTE FUNCTION public.guard_booker_payment();

-- 4. Apply a booker to a game (internal) -------------------------------------
-- Removes the previous booker's BOOKER row (they then pay like anyone else),
-- puts the new booker IN and marks them paid with their advance.
CREATE OR REPLACE FUNCTION public.apply_game_booker(
  p_game_id UUID,
  p_booker UUID,
  p_actor UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_game public.games%ROWTYPE;
  v_share NUMERIC(10, 2);
BEGIN
  SELECT * INTO v_game FROM public.games WHERE id = p_game_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Game not found';
  END IF;

  PERFORM set_config('stattracker.booker_change', '1', true);

  DELETE FROM public.game_payments
  WHERE game_id = p_game_id AND method = 'BOOKER'
    AND (p_booker IS NULL OR user_id <> p_booker);

  IF p_booker IS NOT NULL THEN
    INSERT INTO public.game_registrations (game_id, user_id, response, joined_at, updated_at)
    VALUES (p_game_id, p_booker, 'IN', NOW(), NOW())
    ON CONFLICT (game_id, user_id) DO UPDATE
    SET response = 'IN',
        joined_at = CASE WHEN public.game_registrations.response = 'OUT'
                         THEN NOW() ELSE public.game_registrations.joined_at END,
        updated_at = NOW();

    v_share := LEAST(v_game.booking_advance, v_game.amount_per_player);

    INSERT INTO public.game_payments (
      game_id, user_id, amount, method, status, collected_by, paid_to_turf,
      verified_by, verified_at, updated_at
    ) VALUES (
      p_game_id, p_booker, v_share, 'BOOKER', 'VERIFIED', p_booker, false,
      p_actor, NOW(), NOW()
    )
    ON CONFLICT (game_id, user_id) DO UPDATE
    SET amount = EXCLUDED.amount,
        method = 'BOOKER',
        status = 'VERIFIED',
        collected_by = p_booker,
        paid_to_turf = false,
        recipient_profile_id = NULL,
        utr = NULL,
        rejection_reason = NULL,
        refund_from_status = NULL,
        verified_by = EXCLUDED.verified_by,
        verified_at = NOW(),
        updated_at = NOW();
  END IF;

  PERFORM set_config('stattracker.booker_change', '0', true);
END;
$$;

REVOKE ALL ON FUNCTION public.apply_game_booker(UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;

-- 5. Admin: set booker / collector / advance ----------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_game_roles(
  p_game_id UUID,
  p_booked_by UUID,
  p_collector_id UUID,
  p_booking_advance NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID := auth.uid();
  v_old public.games%ROWTYPE;
  v_advance NUMERIC(10, 2);
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can change who booked or collects.';
  END IF;

  SELECT * INTO v_old FROM public.games WHERE id = p_game_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Game not found';
  END IF;

  v_advance := COALESCE(p_booking_advance, v_old.booking_advance);
  IF v_advance < 0 THEN
    RAISE EXCEPTION 'The advance can''t be negative.';
  END IF;

  UPDATE public.games
  SET booked_by = p_booked_by,
      -- Collector defaults to the booker: store NULL when they're the same
      collector_id = NULLIF(p_collector_id, p_booked_by),
      booking_advance = v_advance,
      updated_at = NOW()
  WHERE id = p_game_id;

  PERFORM public.apply_game_booker(p_game_id, p_booked_by, v_admin_id);

  INSERT INTO public.payment_audit_logs (payment_id, game_id, action, performed_by, details)
  VALUES (NULL, p_game_id, 'SET_GAME_ROLES', v_admin_id,
          jsonb_build_object('booked_by', p_booked_by, 'collector_id', p_collector_id,
                             'booking_advance', v_advance,
                             'previous_booked_by', v_old.booked_by,
                             'previous_collector_id', v_old.collector_id,
                             'previous_booking_advance', v_old.booking_advance));

  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_game_roles(UUID, UUID, UUID, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_game_roles(UUID, UUID, UUID, NUMERIC) TO authenticated;

-- 6. Admin: who has this payment ---------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_payment_holder(
  p_payment_id UUID,
  p_holder UUID,
  p_paid_to_turf BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment public.game_payments%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can change who holds a payment.';
  END IF;

  SELECT * INTO v_payment FROM public.game_payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment record not found.';
  END IF;
  IF v_payment.method = 'BOOKER' THEN
    RAISE EXCEPTION 'The booker''s advance was paid to the turf.';
  END IF;

  UPDATE public.game_payments
  SET collected_by = CASE WHEN p_paid_to_turf THEN NULL ELSE p_holder END,
      paid_to_turf = COALESCE(p_paid_to_turf, false),
      updated_at = NOW()
  WHERE id = p_payment_id;

  INSERT INTO public.payment_audit_logs (payment_id, game_id, action, performed_by, details)
  VALUES (p_payment_id, v_payment.game_id, 'SET_PAYMENT_HOLDER', auth.uid(),
          jsonb_build_object('user_id', v_payment.user_id, 'holder', p_holder,
                             'paid_to_turf', p_paid_to_turf,
                             'previous_holder', v_payment.collected_by,
                             'previous_paid_to_turf', v_payment.paid_to_turf));

  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_payment_holder(UUID, UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_payment_holder(UUID, UUID, BOOLEAN) TO authenticated;

-- 7. Admin: record / undo a money move ----------------------------------------
CREATE OR REPLACE FUNCTION public.admin_record_money_move(
  p_game_id UUID,
  p_from_user UUID,
  p_to_user UUID,
  p_to_turf BOOLEAN,
  p_amount NUMERIC,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can record money moves.';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Enter an amount above zero.';
  END IF;
  IF p_from_user IS NULL THEN
    RAISE EXCEPTION 'Pick who handed over the money.';
  END IF;
  IF NOT COALESCE(p_to_turf, false) AND (p_to_user IS NULL OR p_to_user = p_from_user) THEN
    RAISE EXCEPTION 'Pick who received the money.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.games WHERE id = p_game_id) THEN
    RAISE EXCEPTION 'Game not found';
  END IF;

  INSERT INTO public.game_money_moves (game_id, from_user, to_user, to_turf, amount, note, created_by)
  VALUES (p_game_id, p_from_user,
          CASE WHEN p_to_turf THEN NULL ELSE p_to_user END,
          COALESCE(p_to_turf, false), p_amount, NULLIF(TRIM(p_note), ''), auth.uid())
  RETURNING id INTO v_id;

  INSERT INTO public.payment_audit_logs (payment_id, game_id, action, performed_by, details)
  VALUES (NULL, p_game_id, 'MONEY_MOVE_RECORDED', auth.uid(),
          jsonb_build_object('move_id', v_id, 'from_user', p_from_user, 'to_user', p_to_user,
                             'to_turf', p_to_turf, 'amount', p_amount));

  -- Non-admin clients refresh on games realtime events
  UPDATE public.games SET updated_at = NOW() WHERE id = p_game_id;

  RETURN jsonb_build_object('success', true, 'id', v_id);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_record_money_move(UUID, UUID, UUID, BOOLEAN, NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_record_money_move(UUID, UUID, UUID, BOOLEAN, NUMERIC, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_delete_money_move(p_move_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_move public.game_money_moves%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can undo money moves.';
  END IF;

  DELETE FROM public.game_money_moves WHERE id = p_move_id RETURNING * INTO v_move;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Money move not found.';
  END IF;

  INSERT INTO public.payment_audit_logs (payment_id, game_id, action, performed_by, details)
  VALUES (NULL, v_move.game_id, 'MONEY_MOVE_UNDONE', auth.uid(), to_jsonb(v_move));

  UPDATE public.games SET updated_at = NOW() WHERE id = v_move.game_id;

  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_money_move(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_money_move(UUID) TO authenticated;

-- 8. Money trail for everyone (names + amounts, no UTRs) ---------------------
CREATE OR REPLACE FUNCTION public.get_game_money_trail(p_game_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE jsonb_build_object(
    'booked_by', g.booked_by,
    'collector_id', COALESCE(g.collector_id, g.booked_by),
    'booking_advance', g.booking_advance,
    'payments', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', p.id,
        'user_id', p.user_id,
        'status', p.status,
        'method', p.method,
        'amount', p.amount,
        'paid_to_turf', p.paid_to_turf,
        'holder_id', CASE
          WHEN p.method = 'BOOKER' THEN p.user_id
          WHEN p.paid_to_turf THEN NULL
          ELSE COALESCE(p.collected_by, pp.owner_user_id, g.collector_id, g.booked_by)
        END
      ))
      FROM public.game_payments p
      LEFT JOIN public.payment_profiles pp ON pp.id = p.recipient_profile_id
      WHERE p.game_id = g.id
    ), '[]'::jsonb),
    'moves', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', m.id,
        'from_user', m.from_user,
        'to_user', m.to_user,
        'to_turf', m.to_turf,
        'amount', m.amount,
        'note', m.note,
        'created_at', m.created_at
      ) ORDER BY m.created_at)
      FROM public.game_money_moves m
      WHERE m.game_id = g.id
    ), '[]'::jsonb),
    'names', COALESCE((
      SELECT jsonb_object_agg(pr.id::text, pr.username)
      FROM public.profiles pr
      WHERE pr.id IN (
        SELECT g.booked_by UNION SELECT g.collector_id
        UNION SELECT p.user_id FROM public.game_payments p WHERE p.game_id = g.id
        UNION SELECT p.collected_by FROM public.game_payments p WHERE p.game_id = g.id
        UNION SELECT pp.owner_user_id FROM public.game_payments p
              JOIN public.payment_profiles pp ON pp.id = p.recipient_profile_id
              WHERE p.game_id = g.id
        UNION SELECT m.from_user FROM public.game_money_moves m WHERE m.game_id = g.id
        UNION SELECT m.to_user FROM public.game_money_moves m WHERE m.game_id = g.id
      )
    ), '{}'::jsonb)
  ) END
  FROM public.games g
  WHERE g.id = p_game_id;
$$;

REVOKE ALL ON FUNCTION public.get_game_money_trail(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_game_money_trail(UUID) TO authenticated;

-- 9. 15 players: 30 more minutes, turf cost up by half ------------------------
CREATE OR REPLACE FUNCTION public.sync_game_squad_capacity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.response = 'IN' THEN
    UPDATE public.games g
    SET squad_capacity = 15,
        duration_minutes = CASE WHEN g.duration_minutes < 90 THEN g.duration_minutes + 30 ELSE g.duration_minutes END,
        total_turf_cost = CASE WHEN g.duration_minutes < 90 THEN ROUND(g.total_turf_cost * 1.5) ELSE g.total_turf_cost END,
        updated_at = NOW()
    WHERE g.id = NEW.game_id
      AND g.squad_capacity < 15
      AND (SELECT COUNT(*) FROM public.game_registrations r
           WHERE r.game_id = NEW.game_id AND r.response = 'IN') >= 15;
  END IF;
  RETURN NULL;
END;
$$;

-- 10. Weekly auto-created games get the usual booker and collector -----------
CREATE OR REPLACE FUNCTION public.create_scheduled_game()
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  s public.game_schedule%ROWTYPE;
  v_today DATE;
  v_next DATE;
  v_week_start DATE;
  v_game_id UUID;
BEGIN
  SELECT * INTO s FROM public.game_schedule WHERE id FOR UPDATE;
  IF NOT FOUND OR NOT s.active THEN
    RETURN NULL;
  END IF;

  v_today := (NOW() AT TIME ZONE s.timezone)::date;
  v_next := public.next_scheduled_game_date();

  IF v_next - v_today > s.open_days_before THEN
    RETURN NULL;
  END IF;

  v_week_start := v_next - ((EXTRACT(ISODOW FROM v_next)::int) - 1);
  IF EXISTS (
    SELECT 1 FROM public.games
    WHERE game_date BETWEEN v_week_start AND v_week_start + 6
  ) THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.games (
    game_date, start_time, location, amount_per_player, total_turf_cost,
    duration_minutes, mode, status, booked_by, collector_id, booking_advance
  ) VALUES (
    v_next, s.start_time, s.location, s.amount_per_player, s.total_turf_cost,
    s.duration_minutes, 'STANDARD', 'REGISTRATION_OPEN',
    s.default_booked_by, NULLIF(s.default_collector_id, s.default_booked_by), s.booking_advance
  )
  RETURNING id INTO v_game_id;

  IF s.default_booked_by IS NOT NULL THEN
    PERFORM public.apply_game_booker(v_game_id, s.default_booked_by, NULL);
  END IF;

  RETURN v_game_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_scheduled_game() FROM PUBLIC, anon, authenticated;
