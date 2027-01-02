-- Events copied from the phone calendars a person chose. The partner sees title and time. Notes and
-- places are never stored. Only replace_external_events() is meant to write here.
CREATE TABLE IF NOT EXISTS public.external_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  couple_id UUID NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  start_datetime TIMESTAMPTZ NOT NULL,
  end_datetime TIMESTAMPTZ NOT NULL,
  is_all_day BOOLEAN NOT NULL,
  -- The days of an all-day event, which are the same in every time zone. The end is exclusive.
  start_date DATE,
  end_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_datetime >= start_datetime),
  CHECK (
    CASE WHEN is_all_day
      THEN start_date IS NOT NULL AND end_date IS NOT NULL AND end_date > start_date
      ELSE start_date IS NULL AND end_date IS NULL
    END
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS external_events_once_key
  ON public.external_events (user_id, start_datetime, end_datetime, is_all_day, title);
CREATE INDEX IF NOT EXISTS external_events_couple_idx
  ON public.external_events (couple_id, start_datetime);

ALTER TABLE public.external_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.external_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.external_events TO authenticated;

DROP POLICY IF EXISTS "External events viewable by couple" ON public.external_events;
DROP POLICY IF EXISTS "Users can add own external events" ON public.external_events;
DROP POLICY IF EXISTS "Users can delete own external events" ON public.external_events;

CREATE POLICY "External events viewable by couple"
  ON public.external_events FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR (public.get_my_couple_id() IS NOT NULL AND couple_id = public.get_my_couple_id())
  );

CREATE POLICY "Users can add own external events"
  ON public.external_events FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid() AND couple_id = public.get_my_couple_id());

CREATE POLICY "Users can delete own external events"
  ON public.external_events FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- Replaces everything a person copied at once. Rows that stay the same are left alone, so the
-- partner's app hears only about real changes. Runs with the caller's rights: the policies apply.
CREATE OR REPLACE FUNCTION public.replace_external_events(p_user_id UUID, p_events JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_couple_id UUID := public.get_my_couple_id();
BEGIN
  -- Somebody else may have signed in on the phone since the events were read.
  IF auth.uid() IS NULL OR p_user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  IF v_couple_id IS NULL THEN
    RAISE EXCEPTION 'No couple' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_events) IS DISTINCT FROM 'array' OR jsonb_array_length(p_events) > 2000 THEN
    RAISE EXCEPTION 'Too many events' USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.external_events e
  WHERE e.user_id = p_user_id
    AND (
      e.couple_id <> v_couple_id
      OR NOT EXISTS (
        SELECT 1
        FROM jsonb_to_recordset(p_events) AS n(
          title TEXT, start_datetime TIMESTAMPTZ, end_datetime TIMESTAMPTZ, is_all_day BOOLEAN
        )
        WHERE n.title = e.title
          AND n.start_datetime = e.start_datetime
          AND n.end_datetime = e.end_datetime
          AND n.is_all_day = e.is_all_day
      )
    );

  INSERT INTO public.external_events
    (user_id, couple_id, title, start_datetime, end_datetime, is_all_day, start_date, end_date)
  SELECT p_user_id, v_couple_id, n.title, n.start_datetime, n.end_datetime, n.is_all_day,
    n.start_date, n.end_date
  FROM jsonb_to_recordset(p_events) AS n(
    title TEXT, start_datetime TIMESTAMPTZ, end_datetime TIMESTAMPTZ, is_all_day BOOLEAN,
    start_date DATE, end_date DATE
  )
  ON CONFLICT DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_external_events(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.replace_external_events(UUID, JSONB) TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'external_events'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.external_events;
  END IF;
END $$;
