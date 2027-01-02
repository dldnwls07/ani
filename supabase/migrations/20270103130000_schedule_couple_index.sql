CREATE INDEX IF NOT EXISTS schedules_couple_start_idx
  ON public.schedules (couple_id, start_datetime);
