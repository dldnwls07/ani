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
