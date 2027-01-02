-- CoupleConnect Supabase Database Schema & RLS Policies
-- Version: 2.1 (Idempotent - safe to execute multiple times on fresh or existing DBs)
-- Usage: Run in Supabase Dashboard > SQL Editor

-- ============================================================
-- 1. Extensions
-- ============================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- 2. Tables (IF NOT EXISTS for safe re-execution)
-- ============================================================

-- 2.1 Couples
CREATE TABLE IF NOT EXISTS public.couples (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invite_code VARCHAR(6) UNIQUE NOT NULL,
  partner_1_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  partner_2_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  connection_date DATE,
  theme_preference JSONB DEFAULT '{"primary": "#FF6B6B", "secondary": "#4ECDC4"}'::jsonb,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.couples'::regclass AND conname = 'unique_partner_1'
  ) THEN
    ALTER TABLE public.couples ADD CONSTRAINT unique_partner_1 UNIQUE (partner_1_id);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.couples'::regclass AND conname = 'unique_partner_2'
  ) THEN
    ALTER TABLE public.couples ADD CONSTRAINT unique_partner_2 UNIQUE (partner_2_id);
  END IF;
END $$;

-- 2.2 Profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nickname VARCHAR(50) NOT NULL,
  avatar_url TEXT,
  couple_id UUID REFERENCES public.couples(id) ON DELETE SET NULL,
  status_message VARCHAR(50) DEFAULT '온라인',
  status_updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2.3 Schedules
CREATE TABLE IF NOT EXISTS public.schedules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  couple_id UUID NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  creator_id UUID NOT NULL REFERENCES public.profiles(id),
  title VARCHAR(100) NOT NULL,
  description TEXT,
  start_datetime TIMESTAMPTZ NOT NULL,
  end_datetime TIMESTAMPTZ NOT NULL,
  is_all_day BOOLEAN DEFAULT FALSE,
  location_data JSONB,
  schedule_type VARCHAR(20) DEFAULT 'SHARED', -- 'SHARED', 'PRIVATE', 'HIDDEN'
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2.4 Wishlists
CREATE TABLE IF NOT EXISTS public.wishlists (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  couple_id UUID NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  creator_id UUID NOT NULL REFERENCES public.profiles(id),
  pioneer_url TEXT,
  title VARCHAR(100) NOT NULL,
  category VARCHAR(30), -- 'CAFE', 'RESTAURANT', 'EXHIBITION', 'TRIP', 'ETC'
  agreed_by VARCHAR(50)[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2.5 Anniversaries
CREATE TABLE IF NOT EXISTS public.anniversaries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  couple_id UUID NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  title VARCHAR(100) NOT NULL,
  anniversary_date DATE NOT NULL,
  is_recurring BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2.6 Messages
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  couple_id UUID NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES public.profiles(id), -- NULL indicates AI message
  content TEXT NOT NULL,
  message_type VARCHAR(20) DEFAULT 'TEXT', -- 'TEXT', 'IMAGE', 'SYSTEM'
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 3. Security Helper Functions & Integrity Triggers
-- ============================================================

-- Non-recursive SECURITY DEFINER lookup for the current authenticated user's couple_id.
-- NOTE: STABLE volatility is security-critical for pre-UPDATE snapshot semantics in WITH CHECK.
CREATE OR REPLACE FUNCTION public.get_my_couple_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT couple_id
  FROM public.profiles
  WHERE id = auth.uid()
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_my_couple_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_couple_id() TO authenticated;

-- Defense-in-depth: block clients from mutating profiles.couple_id directly
CREATE OR REPLACE FUNCTION public.protect_profile_couple_id()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    IF NEW.couple_id IS DISTINCT FROM OLD.couple_id THEN
      RAISE EXCEPTION 'Direct modification of profile couple_id is not allowed.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_couple_id ON public.profiles;
CREATE TRIGGER trg_protect_profile_couple_id
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_couple_id();

-- Enforce server timestamps on client-originated couple creation so invite expiry cannot be bypassed
CREATE OR REPLACE FUNCTION public.normalize_couple_timestamps()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    NEW.created_at := NOW();
    NEW.updated_at := NOW();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_normalize_couple_timestamps ON public.couples;
CREATE TRIGGER trg_normalize_couple_timestamps
  BEFORE INSERT ON public.couples
  FOR EACH ROW
  EXECUTE FUNCTION public.normalize_couple_timestamps();

-- Prevent clients from mutating couple membership, invite_code, or created_at directly via UPDATE
CREATE OR REPLACE FUNCTION public.protect_couple_membership()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    IF NEW.partner_1_id IS DISTINCT FROM OLD.partner_1_id
       OR NEW.partner_2_id IS DISTINCT FROM OLD.partner_2_id
       OR NEW.invite_code IS DISTINCT FROM OLD.invite_code
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Direct modification of couple membership, invite code, or created_at is not allowed.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_couple_membership ON public.couples;
CREATE TRIGGER trg_protect_couple_membership
  BEFORE UPDATE ON public.couples
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_couple_membership();

-- Shared trigger: prevent clients from changing immutable creator_id or couple_id columns
CREATE OR REPLACE FUNCTION public.protect_ownership_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    IF NEW.creator_id IS DISTINCT FROM OLD.creator_id
       OR NEW.couple_id IS DISTINCT FROM OLD.couple_id THEN
      RAISE EXCEPTION 'Cannot change record creator or couple.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_schedule_ownership ON public.schedules;
CREATE TRIGGER trg_protect_schedule_ownership
  BEFORE UPDATE ON public.schedules
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_ownership_columns();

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

DROP TRIGGER IF EXISTS trg_protect_wishlist_ownership ON public.wishlists;
CREATE TRIGGER trg_protect_wishlist_ownership
  BEFORE UPDATE ON public.wishlists
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_ownership_columns();

-- ============================================================
-- 4. Reset Existing Policies (Idempotent, safe after tables exist)
-- ============================================================
DROP POLICY IF EXISTS "Users can create own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can view own profile or partner" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;

DROP POLICY IF EXISTS "Couples viewable by members" ON public.couples;
DROP POLICY IF EXISTS "Couples insertable by authenticated users" ON public.couples;
DROP POLICY IF EXISTS "Couples updatable by members" ON public.couples;

DROP POLICY IF EXISTS "Schedules viewable by couple" ON public.schedules;
DROP POLICY IF EXISTS "Schedules insertable by couple" ON public.schedules;
DROP POLICY IF EXISTS "Schedules updatable by couple" ON public.schedules;
DROP POLICY IF EXISTS "Schedules deletable by creator" ON public.schedules;

DROP POLICY IF EXISTS "Wishlists viewable by couple" ON public.wishlists;
DROP POLICY IF EXISTS "Wishlists insertable by couple" ON public.wishlists;
DROP POLICY IF EXISTS "Wishlists updatable by couple" ON public.wishlists;
DROP POLICY IF EXISTS "Wishlists deletable by couple" ON public.wishlists;

DROP POLICY IF EXISTS "Anniversaries viewable by couple" ON public.anniversaries;
DROP POLICY IF EXISTS "Anniversaries insertable by couple" ON public.anniversaries;
DROP POLICY IF EXISTS "Anniversaries updatable by couple" ON public.anniversaries;
DROP POLICY IF EXISTS "Anniversaries deletable by couple" ON public.anniversaries;

DROP POLICY IF EXISTS "Messages viewable by couple" ON public.messages;
DROP POLICY IF EXISTS "Messages insertable by couple" ON public.messages;

-- ============================================================
-- 5. Enable Row Level Security (RLS)
-- ============================================================
ALTER TABLE public.couples ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anniversaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- 5.1 Profiles Policies (authenticated only; anon denied by default)
-- ============================================================
CREATE POLICY "Users can create own profile"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND couple_id IS NULL
  );

CREATE POLICY "Users can view own profile or partner"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    auth.uid() = id
    OR (
      public.get_my_couple_id() IS NOT NULL
      AND couple_id = public.get_my_couple_id()
    )
  );

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND couple_id IS NOT DISTINCT FROM public.get_my_couple_id()
  );

-- ============================================================
-- 5.2 Couples Policies (authenticated only)
-- ============================================================
CREATE POLICY "Couples viewable by members"
  ON public.couples FOR SELECT
  TO authenticated
  USING (auth.uid() = partner_1_id OR auth.uid() = partner_2_id);

CREATE POLICY "Couples insertable by authenticated users"
  ON public.couples FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND partner_1_id = auth.uid()
    AND partner_2_id IS NULL
    AND connection_date IS NOT NULL
    AND invite_code ~ '^[A-Z0-9]{6}$'
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND couple_id IS NULL
    )
  );

CREATE POLICY "Couples updatable by members"
  ON public.couples FOR UPDATE
  TO authenticated
  USING (auth.uid() = partner_1_id OR auth.uid() = partner_2_id)
  WITH CHECK (auth.uid() = partner_1_id OR auth.uid() = partner_2_id);

-- ============================================================
-- 5.3 Schedules Policies (authenticated only)
-- ============================================================
CREATE POLICY "Schedules viewable by couple"
  ON public.schedules FOR SELECT
  TO authenticated
  USING (
    public.get_my_couple_id() IS NOT NULL
    AND couple_id = public.get_my_couple_id()
    AND (schedule_type = 'SHARED' OR creator_id = auth.uid())
  );

CREATE POLICY "Schedules insertable by couple"
  ON public.schedules FOR INSERT
  TO authenticated
  WITH CHECK (
    public.get_my_couple_id() IS NOT NULL
    AND couple_id = public.get_my_couple_id()
    AND creator_id = auth.uid()
  );

CREATE POLICY "Schedules updatable by couple"
  ON public.schedules FOR UPDATE
  TO authenticated
  USING (
    public.get_my_couple_id() IS NOT NULL
    AND couple_id = public.get_my_couple_id()
    AND (schedule_type = 'SHARED' OR creator_id = auth.uid())
  )
  WITH CHECK (
    public.get_my_couple_id() IS NOT NULL
    AND couple_id = public.get_my_couple_id()
    AND (schedule_type = 'SHARED' OR creator_id = auth.uid())
  );

CREATE POLICY "Schedules deletable by creator"
  ON public.schedules FOR DELETE
  TO authenticated
  USING (
    creator_id = auth.uid()
    AND public.get_my_couple_id() IS NOT NULL
    AND couple_id = public.get_my_couple_id()
  );

-- ============================================================
-- 5.4 Wishlists Policies (authenticated only)
-- ============================================================
CREATE POLICY "Wishlists viewable by couple"
  ON public.wishlists FOR SELECT
  TO authenticated
  USING (
    public.get_my_couple_id() IS NOT NULL
    AND couple_id = public.get_my_couple_id()
  );

CREATE POLICY "Wishlists insertable by couple"
  ON public.wishlists FOR INSERT
  TO authenticated
  WITH CHECK (
    public.get_my_couple_id() IS NOT NULL
    AND couple_id = public.get_my_couple_id()
    AND creator_id = auth.uid()
  );

CREATE POLICY "Wishlists updatable by couple"
  ON public.wishlists FOR UPDATE
  TO authenticated
  USING (
    public.get_my_couple_id() IS NOT NULL
    AND couple_id = public.get_my_couple_id()
  )
  WITH CHECK (
    public.get_my_couple_id() IS NOT NULL
    AND couple_id = public.get_my_couple_id()
  );

CREATE POLICY "Wishlists deletable by couple"
  ON public.wishlists FOR DELETE
  TO authenticated
  USING (
    public.get_my_couple_id() IS NOT NULL
    AND couple_id = public.get_my_couple_id()
  );

-- ============================================================
-- 5.5 Anniversaries Policies (authenticated only)
-- ============================================================
CREATE POLICY "Anniversaries viewable by couple"
  ON public.anniversaries FOR SELECT
  TO authenticated
  USING (
    public.get_my_couple_id() IS NOT NULL
    AND couple_id = public.get_my_couple_id()
  );

CREATE POLICY "Anniversaries insertable by couple"
  ON public.anniversaries FOR INSERT
  TO authenticated
  WITH CHECK (
    public.get_my_couple_id() IS NOT NULL
    AND couple_id = public.get_my_couple_id()
  );

CREATE POLICY "Anniversaries updatable by couple"
  ON public.anniversaries FOR UPDATE
  TO authenticated
  USING (
    public.get_my_couple_id() IS NOT NULL
    AND couple_id = public.get_my_couple_id()
  )
  WITH CHECK (
    public.get_my_couple_id() IS NOT NULL
    AND couple_id = public.get_my_couple_id()
  );

CREATE POLICY "Anniversaries deletable by couple"
  ON public.anniversaries FOR DELETE
  TO authenticated
  USING (
    public.get_my_couple_id() IS NOT NULL
    AND couple_id = public.get_my_couple_id()
  );

-- ============================================================
-- 5.6 Messages Policies (authenticated only)
-- ============================================================
CREATE POLICY "Messages viewable by couple"
  ON public.messages FOR SELECT
  TO authenticated
  USING (
    public.get_my_couple_id() IS NOT NULL
    AND couple_id = public.get_my_couple_id()
  );

CREATE POLICY "Messages insertable by couple"
  ON public.messages FOR INSERT
  TO authenticated
  WITH CHECK (
    public.get_my_couple_id() IS NOT NULL
    AND couple_id = public.get_my_couple_id()
    AND (sender_id IS NULL OR sender_id = auth.uid())
  );

-- ============================================================
-- 6. RPC Function: Match Couple by Invite Code
-- ============================================================
-- Both partners have to pick the same first day, and an invite lasts five minutes.
-- The version without a date would skip the first check.
DROP FUNCTION IF EXISTS public.match_couple(VARCHAR);

CREATE OR REPLACE FUNCTION public.match_couple(p_invite_code VARCHAR, p_connection_date DATE)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_couple_id UUID;
  v_partner_1 UUID;
  v_connection_date DATE;
  v_my_id UUID;
  v_locked_count INT;
  v_already_coupled_count INT;
BEGIN
  v_my_id := auth.uid();

  IF v_my_id IS NULL THEN
    RAISE EXCEPTION '로그인이 필요합니다.';
  END IF;

  -- Lock candidate couple row to prevent concurrent matching races
  SELECT id, partner_1_id, connection_date INTO v_couple_id, v_partner_1, v_connection_date
  FROM public.couples
  WHERE invite_code = UPPER(TRIM(p_invite_code))
    AND partner_1_id IS NOT NULL
    AND partner_2_id IS NULL
    AND is_active = TRUE
    AND created_at >= NOW() - INTERVAL '5 minutes'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION '유효하지 않거나 만료된 초대 코드입니다.';
  END IF;

  IF v_partner_1 = v_my_id THEN
    RAISE EXCEPTION '본인이 생성한 코드로는 매칭할 수 없습니다.';
  END IF;

  -- Lock both profiles in deterministic UUID order to avoid deadlocks and verify both exist & are unmatched
  WITH locked_profiles AS (
    SELECT id, couple_id
    FROM public.profiles
    WHERE id IN (v_partner_1, v_my_id)
    ORDER BY id
    FOR UPDATE
  )
  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE couple_id IS NOT NULL)
  INTO v_locked_count, v_already_coupled_count
  FROM locked_profiles;

  IF v_locked_count < 2 THEN
    RAISE EXCEPTION '프로필이 존재하지 않습니다.';
  END IF;

  IF v_already_coupled_count > 0 THEN
    RAISE EXCEPTION '이미 커플에 연결되어 있습니다.';
  END IF;

  -- Never says which day the partner picked: the code alone must not reveal it
  IF p_connection_date IS NULL OR v_connection_date IS DISTINCT FROM p_connection_date THEN
    RAISE EXCEPTION '처음 만난 날이 상대방이 고른 날과 달라요. 함께 확인하고 다시 골라 주세요.';
  END IF;

  -- Clean up any stale pending invite created by the joining user so it cannot hijack later
  DELETE FROM public.couples
  WHERE partner_1_id = v_my_id
    AND partner_2_id IS NULL
    AND id <> v_couple_id;

  UPDATE public.couples
  SET partner_2_id = v_my_id,
      updated_at = NOW()
  WHERE id = v_couple_id;

  UPDATE public.profiles
  SET couple_id = v_couple_id,
      updated_at = NOW()
  WHERE id IN (v_partner_1, v_my_id);

  RETURN v_couple_id;
END;
$$;

REVOKE ALL ON FUNCTION public.match_couple(VARCHAR, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.match_couple(VARCHAR, DATE) TO authenticated;

-- Lets someone replace an invite nobody has used. A couple that lost a partner still has its data,
-- so it is not an invite.
DROP POLICY IF EXISTS "Unused invites deletable by creator" ON public.couples;
CREATE POLICY "Unused invites deletable by creator"
  ON public.couples FOR DELETE
  TO authenticated
  USING (
    auth.uid() = partner_1_id
    AND partner_2_id IS NULL
    AND id IS DISTINCT FROM public.get_my_couple_id()
  );

-- Every new invite starts with a first day; existing couples are unaffected.
DROP POLICY IF EXISTS "Couples insertable by authenticated users" ON public.couples;
CREATE POLICY "Couples insertable by authenticated users"
  ON public.couples FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND partner_1_id = auth.uid()
    AND partner_2_id IS NULL
    AND connection_date IS NOT NULL
    AND invite_code ~ '^[A-Z0-9]{6}$'
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND couple_id IS NULL
    )
  );

-- ============================================================
-- 6.1 Date Course Survey and Daily Limit
-- ============================================================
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

-- ============================================================
-- 7. Realtime Publication Setup (Idempotent)
-- ============================================================
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['messages', 'schedules', 'profiles', 'wishlists', 'couples']
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END $$;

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

-- ============================================================
-- Allowed values (migrations/20270102210000_value_constraints.sql)
-- ============================================================
-- The values the apps rely on, so no client can store a row that they cannot read.
-- Rows from before are repaired to what the apps already show for them.
UPDATE public.schedules SET is_all_day = FALSE WHERE is_all_day IS NULL;
UPDATE public.schedules SET end_datetime = start_datetime WHERE end_datetime < start_datetime;
-- Nobody knows who may see these, so only their creator does.
UPDATE public.schedules SET schedule_type = 'PRIVATE'
  WHERE schedule_type IS NULL OR schedule_type NOT IN ('SHARED', 'PRIVATE', 'HIDDEN');
UPDATE public.anniversaries SET is_recurring = TRUE WHERE is_recurring IS NULL;
UPDATE public.wishlists SET agreed_by = '{}' WHERE agreed_by IS NULL;
UPDATE public.wishlists SET category = 'ETC'
  WHERE category IS NULL OR category NOT IN ('CAFE', 'RESTAURANT', 'EXHIBITION', 'TRIP', 'ETC');
UPDATE public.messages SET message_type = 'TEXT'
  WHERE message_type IS NULL OR message_type NOT IN ('TEXT', 'IMAGE', 'SYSTEM');

ALTER TABLE public.couples
  DROP CONSTRAINT IF EXISTS couples_invite_code_check,
  ADD CONSTRAINT couples_invite_code_check CHECK (invite_code ~ '^[A-Z0-9]{6}$');

ALTER TABLE public.schedules
  ALTER COLUMN is_all_day SET NOT NULL,
  ALTER COLUMN schedule_type SET NOT NULL,
  DROP CONSTRAINT IF EXISTS schedules_type_check,
  ADD CONSTRAINT schedules_type_check CHECK (schedule_type IN ('SHARED', 'PRIVATE', 'HIDDEN')),
  DROP CONSTRAINT IF EXISTS schedules_times_check,
  ADD CONSTRAINT schedules_times_check CHECK (end_datetime >= start_datetime);

ALTER TABLE public.anniversaries
  ALTER COLUMN is_recurring SET NOT NULL;

ALTER TABLE public.wishlists
  ALTER COLUMN agreed_by SET NOT NULL,
  ALTER COLUMN category SET DEFAULT 'ETC',
  ALTER COLUMN category SET NOT NULL,
  DROP CONSTRAINT IF EXISTS wishlists_category_check,
  ADD CONSTRAINT wishlists_category_check
    CHECK (category IN ('CAFE', 'RESTAURANT', 'EXHIBITION', 'TRIP', 'ETC'));

ALTER TABLE public.messages
  ALTER COLUMN message_type SET NOT NULL,
  DROP CONSTRAINT IF EXISTS messages_type_check,
  ADD CONSTRAINT messages_type_check CHECK (message_type IN ('TEXT', 'IMAGE', 'SYSTEM'));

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

-- Several weekdays, the nth weekday of a month, and a number of times. Rules from before stay valid.
ALTER TABLE public.schedules
  DROP CONSTRAINT IF EXISTS schedules_recurrence_rule_check,
  ADD CONSTRAINT schedules_recurrence_rule_check CHECK (
    recurrence_rule ~ (
      '^(FREQ=(DAILY|YEARLY)(;INTERVAL=[1-9][0-9]?)?'
      || '|FREQ=WEEKLY(;INTERVAL=[1-9][0-9]?)?(;BYDAY=(SU|MO|TU|WE|TH|FR|SA)(,(SU|MO|TU|WE|TH|FR|SA)){0,6})?'
      || '|FREQ=MONTHLY(;INTERVAL=[1-9][0-9]?)?(;BYDAY=(-1|[1-4])(SU|MO|TU|WE|TH|FR|SA))?)'
      || '(;UNTIL=[0-9]{8}|;COUNT=[1-9][0-9]{0,2})?$'
    )
  );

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

CREATE INDEX IF NOT EXISTS schedules_couple_start_idx
  ON public.schedules (couple_id, start_datetime);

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
