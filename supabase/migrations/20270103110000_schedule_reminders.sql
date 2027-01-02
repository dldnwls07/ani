-- Reminders are personal: the partner neither sees nor changes them.
CREATE TABLE IF NOT EXISTS public.schedule_reminders (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  schedule_id UUID NOT NULL REFERENCES public.schedules(id) ON DELETE CASCADE,
  -- Counted back from the start, or from 9 in the morning for an all-day schedule.
  minutes_before INTEGER NOT NULL CHECK (minutes_before BETWEEN 0 AND 40320),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, schedule_id)
);

CREATE INDEX IF NOT EXISTS schedule_reminders_schedule_idx
  ON public.schedule_reminders (schedule_id);

ALTER TABLE public.schedule_reminders ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.schedule_reminders FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.schedule_reminders TO authenticated;

DROP POLICY IF EXISTS "Users can view own reminders" ON public.schedule_reminders;
DROP POLICY IF EXISTS "Users can create own reminders" ON public.schedule_reminders;
DROP POLICY IF EXISTS "Users can update own reminders" ON public.schedule_reminders;
DROP POLICY IF EXISTS "Users can delete own reminders" ON public.schedule_reminders;

CREATE POLICY "Users can view own reminders"
  ON public.schedule_reminders FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- The policies of schedules apply inside the check, so only a schedule the user can see counts.
CREATE POLICY "Users can create own reminders"
  ON public.schedule_reminders FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.schedules s WHERE s.id = schedule_id)
  );

CREATE POLICY "Users can update own reminders"
  ON public.schedule_reminders FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.schedules s WHERE s.id = schedule_id)
  );

CREATE POLICY "Users can delete own reminders"
  ON public.schedule_reminders FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());
