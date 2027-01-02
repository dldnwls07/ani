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
