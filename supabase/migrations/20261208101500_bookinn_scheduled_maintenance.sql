-- BookInn scheduled maintenance.
-- Runs inside Supabase Postgres so Vercel does not need a permanently running timer.
-- Expires unpaid booking holds and completes departed stays/review notifications.

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

-- Supabase Cron installation grants its postgres role access to the scheduler metadata.
GRANT USAGE ON SCHEMA cron TO postgres;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA cron TO postgres;

CREATE OR REPLACE FUNCTION public.bookinn_run_maintenance()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_expired_count integer := 0;
  v_completed_count integer := 0;
BEGIN
  -- Avoid overlapping executions if a manual maintenance run and Cron coincide.
  IF NOT pg_try_advisory_xact_lock(582734019771::bigint) THEN
    RETURN jsonb_build_object('skipped', true, 'reason', 'maintenance_already_running');
  END IF;

  WITH expired AS (
    UPDATE public.bookings
       SET status = 'expired'
     WHERE status = 'pending_payment'
       AND hold_expires_at IS NOT NULL
       AND hold_expires_at <= now()
     RETURNING id
  ),
  abandoned_payments AS (
    UPDATE public.payments AS p
       SET status = 'abandoned',
           failed_at = COALESCE(p.failed_at, now())
     WHERE p.booking_id IN (SELECT id FROM expired)
       AND p.status IN ('initialized', 'pending')
     RETURNING p.id
  )
  SELECT COUNT(*)::integer
    INTO v_expired_count
    FROM expired;

  WITH completed AS (
    UPDATE public.bookings
       SET status = 'completed',
           completed_at = COALESCE(completed_at, now())
     WHERE status IN ('confirmed', 'checked_in')
       AND check_out <= CURRENT_DATE
     RETURNING id, guest_id, booking_reference, property_name_snapshot
  ),
  review_notifications AS (
    INSERT INTO public.notifications (user_id, category, title, body, data)
    SELECT
      c.guest_id,
      'review_reminder',
      'How was your stay?',
      'Your stay at ' || c.property_name_snapshot || ' has ended. You can now leave a review.',
      jsonb_build_object(
        'bookingId', c.id,
        'bookingReference', c.booking_reference
      )
    FROM completed AS c
    WHERE NOT EXISTS (
      SELECT 1
        FROM public.notifications AS n
       WHERE n.user_id = c.guest_id
         AND n.category = 'review_reminder'
         AND n.data->>'bookingId' = c.id::text
    )
    RETURNING id
  )
  SELECT COUNT(*)::integer
    INTO v_completed_count
    FROM completed;

  RETURN jsonb_build_object(
    'expiredBookingHolds', v_expired_count,
    'completedDepartedStays', v_completed_count
  );
END;
$function$;

-- The scheduler runs as the role that creates the job (the Supabase SQL editor /
-- migration connection is normally postgres). Do not expose this function to app roles.
REVOKE ALL ON FUNCTION public.bookinn_run_maintenance() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.bookinn_run_maintenance() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bookinn_run_maintenance() TO postgres;

DO $schedule$
DECLARE
  existing_job_id bigint;
BEGIN
  SELECT jobid
    INTO existing_job_id
    FROM cron.job
   WHERE jobname = 'bookinn-maintenance-every-minute';

  IF existing_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(existing_job_id);
  END IF;

  PERFORM cron.schedule(
    'bookinn-maintenance-every-minute',
    '* * * * *',
    'SELECT public.bookinn_run_maintenance();'
  );
END;
$schedule$;
