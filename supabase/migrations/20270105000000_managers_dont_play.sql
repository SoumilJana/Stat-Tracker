-- Migration: a manager follows the games but can't join or pay. OUT responses stay allowed.

BEGIN;

CREATE OR REPLACE FUNCTION public.block_manager_play()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.user_id AND role::text = 'manager') THEN
    RAISE EXCEPTION 'Managers cannot join or pay for games';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_block_manager_join ON public.game_registrations;
CREATE TRIGGER trg_block_manager_join
  BEFORE INSERT OR UPDATE ON public.game_registrations
  FOR EACH ROW WHEN (NEW.response = 'IN')
  EXECUTE FUNCTION public.block_manager_play();

DROP TRIGGER IF EXISTS trg_block_manager_payment ON public.game_payments;
CREATE TRIGGER trg_block_manager_payment
  BEFORE INSERT ON public.game_payments
  FOR EACH ROW EXECUTE FUNCTION public.block_manager_play();

COMMIT;
