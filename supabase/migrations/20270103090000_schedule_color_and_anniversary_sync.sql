-- A colour the couple may give a schedule, and live anniversaries.
ALTER TABLE public.schedules
  ADD COLUMN IF NOT EXISTS color TEXT,
  DROP CONSTRAINT IF EXISTS schedules_color_check,
  ADD CONSTRAINT schedules_color_check
    CHECK (color IN ('ORANGE', 'YELLOW', 'GREEN', 'BLUE', 'PURPLE', 'PINK'));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'anniversaries'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.anniversaries;
  END IF;
END $$;
