-- Date course survey: the tastes each person saved, and how many courses an account asked for.
-- Additive only.
CREATE TABLE IF NOT EXISTS public.date_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  -- The allowed codes live in domain/course. The size check only stops oversized values.
  moods TEXT[] NOT NULL DEFAULT '{}' CHECK (pg_column_size(moods) < 500),
  foods TEXT[] NOT NULL DEFAULT '{}' CHECK (pg_column_size(foods) < 500),
  avoid VARCHAR(60) NOT NULL DEFAULT '',
  budget VARCHAR(20),
  transport VARCHAR(20),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.course_usage (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Calendar day in Korean time.
  used_on DATE NOT NULL,
  used_count SMALLINT NOT NULL,
  -- Places swapped by the AI, one counter per recommendation of the day.
  swap_counts SMALLINT[] NOT NULL DEFAULT '{0,0,0}',
  PRIMARY KEY (user_id, used_on)
);

ALTER TABLE public.date_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_usage ENABLE ROW LEVEL SECURITY;

-- Only consume_course_quota() writes usage, so nobody can reset their own count.
REVOKE ALL ON public.course_usage FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.course_usage TO authenticated;
REVOKE ALL ON public.date_preferences FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.date_preferences TO authenticated;

DROP POLICY IF EXISTS "Date preferences viewable by couple" ON public.date_preferences;
DROP POLICY IF EXISTS "Users can create own date preferences" ON public.date_preferences;
DROP POLICY IF EXISTS "Users can update own date preferences" ON public.date_preferences;
DROP POLICY IF EXISTS "Users can view own course usage" ON public.course_usage;

CREATE POLICY "Date preferences viewable by couple"
  ON public.date_preferences FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = date_preferences.user_id
        AND p.couple_id = public.get_my_couple_id()
    )
  );

CREATE POLICY "Users can create own date preferences"
  ON public.date_preferences FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update own date preferences"
  ON public.date_preferences FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can view own course usage"
  ON public.course_usage FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- Takes one of today's recommendations. Returns the day it counted for and how many are left, or -1
-- when none was left to take.
-- A single upsert, so simultaneous requests cannot pass the limit. There is no way to give one
-- back: users can call this themselves, and a refund would undo the limit.
CREATE OR REPLACE FUNCTION public.consume_course_quota()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_limit CONSTANT INT := 3; -- DAILY_COURSE_LIMIT in domain/course
  v_day CONSTANT DATE := (NOW() AT TIME ZONE 'Asia/Seoul')::DATE;
  v_count INT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION '로그인이 필요합니다.';
  END IF;

  INSERT INTO public.course_usage AS usage (user_id, used_on, used_count)
  VALUES (auth.uid(), v_day, 1)
  ON CONFLICT (user_id, used_on) DO UPDATE
    SET used_count = usage.used_count + 1
    WHERE usage.used_count < v_limit
  RETURNING usage.used_count INTO v_count;

  RETURN jsonb_build_object('day', v_day, 'left', COALESCE(v_limit - v_count, -1));
END;
$$;

REVOKE ALL ON FUNCTION public.consume_course_quota() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_course_quota() TO authenticated;

-- Takes one of the swaps of a recommendation, the p_number-th of p_day. Only recommendations that
-- were really made have swaps. Yesterday's still count, for a course open at midnight.
CREATE OR REPLACE FUNCTION public.consume_course_swap(p_day DATE, p_number INT)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_limit CONSTANT INT := 3; -- SWAPS_PER_RECOMMENDATION in domain/course
  v_count INT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION '로그인이 필요합니다.';
  END IF;

  UPDATE public.course_usage
    SET swap_counts[p_number] = swap_counts[p_number] + 1
    WHERE user_id = auth.uid()
      AND used_on = p_day
      AND used_on >= (NOW() AT TIME ZONE 'Asia/Seoul')::DATE - 1
      AND p_number BETWEEN 1 AND used_count
      AND swap_counts[p_number] < v_limit
    RETURNING swap_counts[p_number] INTO v_count;

  RETURN COALESCE(v_limit - v_count, -1);
END;
$$;

REVOKE ALL ON FUNCTION public.consume_course_swap(DATE, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_course_swap(DATE, INT) TO authenticated;
