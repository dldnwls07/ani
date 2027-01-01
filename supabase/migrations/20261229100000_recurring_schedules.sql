-- Recurring schedules, date-based all-day schedules and attendees.
-- Additive only: every new column is empty (or FALSE) for existing rows, which keep their meaning.
-- Terms follow RFC 5545. An edited or cancelled occurrence is a row of its own that points at its
-- series, so changing one occurrence is a single insert.
ALTER TABLE public.schedules
  -- All-day schedules: calendar days without a time zone. end_date is exclusive.
  -- NULL on an all-day row means it was saved before this column existed.
  ADD COLUMN IF NOT EXISTS start_date DATE,
  ADD COLUMN IF NOT EXISTS end_date DATE,
  -- Who the schedule is for, seen from its creator. NULL means nobody said.
  ADD COLUMN IF NOT EXISTS attendee VARCHAR(10)
    CONSTRAINT schedules_attendee_check CHECK (attendee IN ('CREATOR', 'PARTNER', 'BOTH')),
  -- RRULE subset, for example FREQ=WEEKLY;INTERVAL=2;UNTIL=20271231 (last possible day).
  ADD COLUMN IF NOT EXISTS recurrence_rule TEXT
    CONSTRAINT schedules_recurrence_rule_check CHECK (
      recurrence_rule ~ '^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;INTERVAL=[1-9][0-9]?)?(;UNTIL=[0-9]{8})?$'
    ),
  -- IANA zone whose clock a timed series follows.
  ADD COLUMN IF NOT EXISTS time_zone VARCHAR(64),
  -- The series and the original day (RECURRENCE-ID) this row replaces.
  ADD COLUMN IF NOT EXISTS recurring_schedule_id UUID
    REFERENCES public.schedules(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS original_date DATE,
  ADD COLUMN IF NOT EXISTS is_cancelled BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'schedules_all_day_dates_check') THEN
    ALTER TABLE public.schedules ADD CONSTRAINT schedules_all_day_dates_check CHECK (
      (start_date IS NULL AND end_date IS NULL)
      OR (start_date IS NOT NULL AND end_date IS NOT NULL AND is_all_day AND end_date > start_date)
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'schedules_recurrence_check') THEN
    ALTER TABLE public.schedules ADD CONSTRAINT schedules_recurrence_check CHECK (
      (recurring_schedule_id IS NULL) = (original_date IS NULL)
      AND (recurring_schedule_id IS NULL OR recurrence_rule IS NULL)
      AND (recurring_schedule_id IS NOT NULL OR NOT is_cancelled)
      AND (recurrence_rule IS NULL OR time_zone IS NOT NULL)
    );
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS schedules_occurrence_key
  ON public.schedules (recurring_schedule_id, original_date)
  WHERE recurring_schedule_id IS NOT NULL;

-- An occurrence always has the couple and the privacy of its series. The lookup runs with the
-- caller's RLS, so nobody can attach a row to a series they cannot see.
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
  WHERE id = NEW.recurring_schedule_id AND recurring_schedule_id IS NULL;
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

DROP TRIGGER IF EXISTS trg_inherit_recurring_schedule ON public.schedules;
CREATE TRIGGER trg_inherit_recurring_schedule
  BEFORE INSERT OR UPDATE ON public.schedules
  FOR EACH ROW
  EXECUTE FUNCTION public.inherit_recurring_schedule();

-- Changing the privacy of a series changes its occurrences with it, or fails as a whole.
CREATE OR REPLACE FUNCTION public.sync_occurrence_privacy()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.schedules
  SET schedule_type = NEW.schedule_type
  WHERE recurring_schedule_id = NEW.id;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_occurrence_privacy ON public.schedules;
CREATE TRIGGER trg_sync_occurrence_privacy
  AFTER UPDATE ON public.schedules
  FOR EACH ROW
  WHEN (OLD.schedule_type IS DISTINCT FROM NEW.schedule_type AND NEW.recurring_schedule_id IS NULL)
  EXECUTE FUNCTION public.sync_occurrence_privacy();
