-- Migration: Correct payments the v7.5 backfill gave to the wrong person
-- Timestamp: 2026-12-05 01:00:00
--
-- Games paid before anyone was set as booker or collector have a first
-- "booking change" whose previous values are empty. The v7.5 backfill then
-- fell through to the current "Pay to". The person who was set as Pay to by
-- that first change is who received those payments.

UPDATE public.game_payments p
SET collected_by = first_set.holder,
    updated_at = NOW()
FROM (
  SELECT DISTINCT ON (a.game_id)
         a.game_id,
         a.created_at,
         COALESCE(a.details->>'collector_id', a.details->>'booked_by')::uuid AS holder
  FROM public.payment_audit_logs a
  WHERE a.action = 'SET_GAME_ROLES'
  ORDER BY a.game_id, a.created_at
) first_set
WHERE first_set.game_id = p.game_id
  AND (SELECT COALESCE(a.details->>'previous_collector_id', a.details->>'previous_booked_by')
       FROM public.payment_audit_logs a
       WHERE a.game_id = p.game_id AND a.action = 'SET_GAME_ROLES' AND a.created_at = first_set.created_at
       LIMIT 1) IS NULL
  AND first_set.holder IS NOT NULL
  AND COALESCE(p.verified_at, p.updated_at) < first_set.created_at
  AND p.status = 'VERIFIED'
  AND p.method IS DISTINCT FROM 'BOOKER'
  AND NOT COALESCE(p.paid_to_turf, false)
  AND NOT EXISTS (
    SELECT 1 FROM public.payment_profiles pp
    WHERE pp.id = p.recipient_profile_id AND pp.owner_user_id IS NOT NULL
  )
  AND p.collected_by IS DISTINCT FROM first_set.holder
  AND NOT EXISTS (
    SELECT 1 FROM public.payment_audit_logs h
    WHERE h.payment_id = p.id AND h.action = 'SET_PAYMENT_HOLDER'
  );
