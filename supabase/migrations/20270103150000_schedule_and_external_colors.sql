-- Allow custom #RRGGBB hex colors on schedules and store calendar colors on external_events.
ALTER TABLE public.schedules
  DROP CONSTRAINT IF EXISTS schedules_color_check,
  ADD CONSTRAINT schedules_color_check
    CHECK (
      color IN ('ORANGE', 'YELLOW', 'GREEN', 'BLUE', 'PURPLE', 'PINK')
      OR color ~ '^#[0-9A-F]{6}$'
    );

ALTER TABLE public.external_events
  ADD COLUMN IF NOT EXISTS color TEXT,
  DROP CONSTRAINT IF EXISTS external_events_color_check,
  ADD CONSTRAINT external_events_color_check
    CHECK (color ~ '^#[0-9A-F]{6}$');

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
          title TEXT,
          start_datetime TIMESTAMPTZ,
          end_datetime TIMESTAMPTZ,
          is_all_day BOOLEAN,
          color TEXT
        )
        WHERE n.title = e.title
          AND n.start_datetime = e.start_datetime
          AND n.end_datetime = e.end_datetime
          AND n.is_all_day = e.is_all_day
          AND n.color IS NOT DISTINCT FROM e.color
      )
    );

  INSERT INTO public.external_events
    (user_id, couple_id, title, start_datetime, end_datetime, is_all_day, start_date, end_date, color)
  SELECT p_user_id, v_couple_id, n.title, n.start_datetime, n.end_datetime, n.is_all_day,
    n.start_date, n.end_date, n.color
  FROM jsonb_to_recordset(p_events) AS n(
    title TEXT,
    start_datetime TIMESTAMPTZ,
    end_datetime TIMESTAMPTZ,
    is_all_day BOOLEAN,
    start_date DATE,
    end_date DATE,
    color TEXT
  )
  ON CONFLICT DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_external_events(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.replace_external_events(UUID, JSONB) TO authenticated;
