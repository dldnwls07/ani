ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS preferred_map VARCHAR(10);

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_preferred_map_check,
  ADD CONSTRAINT profiles_preferred_map_check
    CHECK (preferred_map IS NULL OR preferred_map IN ('NAVER', 'KAKAO'));

ALTER TABLE public.date_preferences
  ADD COLUMN IF NOT EXISTS mood_other VARCHAR(40) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS food_other VARCHAR(40) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS budget_other VARCHAR(40) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS transport_other VARCHAR(40) NOT NULL DEFAULT '';
