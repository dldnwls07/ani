-- Occurrences can only be added to a schedule that repeats. Those of a series that stopped repeating
-- stay editable, or changing the privacy of that schedule would fail on them.
CREATE OR REPLACE FUNCTION public.inherit_recurring_schedule()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  series public.schedules;
BEGIN
  IF TG_OP = 'UPDATE' AND (
    NEW.recurring_schedule_id IS DISTINCT FROM OLD.recurring_schedule_id
    OR NEW.original_date IS DISTINCT FROM OLD.original_date
  ) THEN
    RAISE EXCEPTION 'Cannot move an occurrence to another series or day.';
  END IF;
  IF NEW.recurring_schedule_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT * INTO series
  FROM public.schedules
  WHERE id = NEW.recurring_schedule_id
    AND recurring_schedule_id IS NULL
    AND (TG_OP = 'UPDATE' OR recurrence_rule IS NOT NULL);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Recurring schedule not found.';
  END IF;

  -- Same rule as deleting a schedule: only its creator may.
  IF NEW.is_cancelled
     AND current_user IN ('authenticated', 'anon')
     AND series.creator_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Only the creator can cancel an occurrence.';
  END IF;

  NEW.couple_id := series.couple_id;
  NEW.schedule_type := series.schedule_type;
  RETURN NEW;
END;
$$;
