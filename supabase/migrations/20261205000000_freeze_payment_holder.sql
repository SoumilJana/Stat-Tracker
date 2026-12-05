-- Migration: A paid share stays with whoever received it
-- Timestamp: 2026-12-05 00:00:00
--
-- Who holds a payment was worked out on every read, falling back to the
-- game's current collector. Changing "Pay to" after people had paid moved
-- money already received to the new person. Now the holder is saved when a
-- payment is marked paid, so a new collector only gets payments from then on.

-- 1. Save the holder when a payment is marked paid ------------------------
CREATE OR REPLACE FUNCTION public.stamp_payment_holder()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'VERIFIED'
     AND NEW.collected_by IS NULL
     AND NOT COALESCE(NEW.paid_to_turf, false)
     AND NEW.method IS DISTINCT FROM 'BOOKER' THEN
    SELECT COALESCE(pp.owner_user_id, g.collector_id, g.booked_by)
      INTO NEW.collected_by
    FROM public.games g
    LEFT JOIN public.payment_profiles pp ON pp.id = NEW.recipient_profile_id
    WHERE g.id = NEW.game_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS stamp_payment_holder ON public.game_payments;
CREATE TRIGGER stamp_payment_holder
  BEFORE INSERT OR UPDATE ON public.game_payments
  FOR EACH ROW EXECUTE FUNCTION public.stamp_payment_holder();

-- 2. Payments already marked paid: give them to whoever was "Pay to" when
--    they were marked paid (the first booking change after that time says who
--    it was before), otherwise to the current one.
UPDATE public.game_payments p
SET collected_by = COALESCE(
      (SELECT pp.owner_user_id FROM public.payment_profiles pp WHERE pp.id = p.recipient_profile_id),
      (SELECT COALESCE(a.details->>'previous_collector_id', a.details->>'previous_booked_by')::uuid
       FROM public.payment_audit_logs a
       WHERE a.game_id = p.game_id
         AND a.action = 'SET_GAME_ROLES'
         AND a.created_at > COALESCE(p.verified_at, p.updated_at)
       ORDER BY a.created_at
       LIMIT 1),
      g.collector_id,
      g.booked_by
    )
FROM public.games g
WHERE g.id = p.game_id
  AND p.status = 'VERIFIED'
  AND p.collected_by IS NULL
  AND NOT COALESCE(p.paid_to_turf, false)
  AND p.method IS DISTINCT FROM 'BOOKER';
