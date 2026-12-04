-- Migration: The green checkmark means "paid by UPI"
-- Timestamp: 2026-12-04 12:00:00
--
-- admin_quick_verify_player recorded every ticked player as CASH, so UPI
-- payments ticked by an admin showed up as cash in the money trail.
-- Cash received is still set from the payment status sheet ("Paid (Cash received)").

CREATE OR REPLACE FUNCTION public.admin_quick_verify_player(
  p_game_id UUID,
  p_target_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID := auth.uid();
  v_game public.games%ROWTYPE;
  v_payment_id UUID;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can perform quick verification.';
  END IF;

  SELECT * INTO v_game FROM public.games WHERE id = p_game_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Game not found';
  END IF;

  INSERT INTO public.game_payments (
    game_id, user_id, amount, method, status, verified_by, verified_at, updated_at
  ) VALUES (
    p_game_id, p_target_user_id, v_game.amount_per_player, 'UPI', 'VERIFIED', v_admin_id, NOW(), NOW()
  )
  ON CONFLICT (game_id, user_id) DO UPDATE
  SET method = 'UPI',
      status = 'VERIFIED',
      paid_to_turf = false,
      verified_by = v_admin_id,
      verified_at = NOW(),
      rejection_reason = NULL,
      updated_at = NOW()
  RETURNING id INTO v_payment_id;

  INSERT INTO public.payment_audit_logs (payment_id, game_id, action, performed_by, details)
  VALUES (
    v_payment_id,
    p_game_id,
    'QUICK_VERIFY_CHECKMARK',
    v_admin_id,
    jsonb_build_object('target_user_id', p_target_user_id, 'amount', v_game.amount_per_player, 'method', 'UPI')
  );

  RETURN jsonb_build_object('success', true, 'payment_id', v_payment_id, 'status', 'VERIFIED');
END;
$$;

-- Fix payments already ticked on games that haven't finished: the tick meant
-- UPI. Skip any an admin later set to "Paid (Cash received)" on purpose.
UPDATE public.game_payments p
SET method = 'UPI',
    updated_at = NOW()
FROM public.games g
WHERE g.id = p.game_id
  AND g.status NOT IN ('COMPLETED', 'CANCELLED')
  AND p.method = 'CASH'
  AND p.status = 'VERIFIED'
  AND EXISTS (
    SELECT 1 FROM public.payment_audit_logs a
    WHERE a.payment_id = p.id AND a.action = 'QUICK_VERIFY_CHECKMARK'
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.payment_audit_logs a
    WHERE a.game_id = p.game_id
      AND a.action = 'ADMIN_SET_STATUS'
      AND a.details->>'user_id' = p.user_id::text
      AND a.details->>'choice' = 'PAID_CASH'
      AND a.created_at > (
        SELECT MAX(q.created_at) FROM public.payment_audit_logs q
        WHERE q.payment_id = p.id AND q.action = 'QUICK_VERIFY_CHECKMARK'
      )
  );
