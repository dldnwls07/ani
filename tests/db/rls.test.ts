import fs from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { uuid_ossp } from '@electric-sql/pglite/contrib/uuid_ossp'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'

const SCHEMA_SQL = fs.readFileSync(
  path.resolve(__dirname, '../../supabase/schema.sql'),
  'utf8'
)

const USER_A = '00000000-0000-0000-0000-00000000000a'
const USER_B = '00000000-0000-0000-0000-00000000000b'
const USER_X = '00000000-0000-0000-0000-0000000000cc'
const USER_NO_PROFILE = '00000000-0000-0000-0000-0000000000dd'

interface QueryOutcome<T = Record<string, unknown>> {
  ok: true
  rows: T[]
  affected: number
}

interface QueryFailure {
  ok: false
  error: string
}

async function createTestDb(): Promise<PGlite> {
  const db = new PGlite({ extensions: { uuid_ossp } })
  await db.exec(`
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (id UUID PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS $$
      SELECT NULLIF(current_setting('request.uid', true), '')::UUID
    $$;
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    GRANT USAGE ON SCHEMA auth, public TO anon, authenticated;
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
    CREATE PUBLICATION supabase_realtime;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
    INSERT INTO auth.users VALUES ('${USER_A}'), ('${USER_B}'), ('${USER_X}'), ('${USER_NO_PROFILE}');
  `)
  return db
}

async function runAs<T = Record<string, unknown>>(
  db: PGlite,
  uid: string | null,
  query: string,
  role: 'authenticated' | 'anon' = 'authenticated'
): Promise<QueryOutcome<T> | QueryFailure> {
  await db.exec(`SET ROLE ${role}; SELECT set_config('request.uid', '${uid ?? ''}', false);`)
  try {
    const result = await db.query<T>(query)
    return {
      ok: true,
      rows: result.rows,
      affected: result.affectedRows ?? 0,
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    }
  } finally {
    await db.exec(`RESET ROLE; SELECT set_config('request.uid', '', false);`)
  }
}

async function setupMatchedCouple(db: PGlite): Promise<string> {
  await db.exec(SCHEMA_SQL)
  await runAs(db, USER_A, `INSERT INTO profiles(id, nickname) VALUES ('${USER_A}', 'Alice')`)
  await runAs(db, USER_B, `INSERT INTO profiles(id, nickname) VALUES ('${USER_B}', 'Bob')`)
  await runAs(db, USER_X, `INSERT INTO profiles(id, nickname) VALUES ('${USER_X}', 'Mallory')`)
  const created = await runAs<{ id: string }>(
    db,
    USER_A,
    `INSERT INTO couples(invite_code, partner_1_id) VALUES ('ABC123', '${USER_A}') RETURNING id`
  )
  if (!created.ok) throw new Error(created.error)
  const matched = await runAs(db, USER_B, `SELECT match_couple('ABC123')`)
  if (!matched.ok) throw new Error(matched.error)
  return created.rows[0].id
}

describe('Supabase RLS policies and schema idempotency', () => {
  let db: PGlite

  beforeEach(async () => {
    db = await createTestDb()
  })

  afterEach(async () => {
    await db.close()
  })

  it('executes schema.sql twice idempotently (including with existing data) and registers realtime tables', async () => {
    const coupleId = await setupMatchedCouple(db)
    await runAs(
      db,
      USER_A,
      `INSERT INTO schedules(couple_id, creator_id, title, start_datetime, end_datetime)
       VALUES ('${coupleId}', '${USER_A}', 'Keep Me', NOW(), NOW())`
    )

    // Re-running schema.sql with live data must succeed with zero data loss
    await expect(db.exec(SCHEMA_SQL)).resolves.toBeDefined()

    const schedules = await runAs<{ title: string }>(db, USER_B, `SELECT title FROM schedules`)
    expect(schedules.ok).toBe(true)
    if (schedules.ok) expect(schedules.rows).toEqual([{ title: 'Keep Me' }])

    const pubTables = await db.query<{ tablename: string }>(
      `SELECT tablename FROM pg_publication_tables WHERE pubname = 'supabase_realtime' ORDER BY tablename`
    )
    expect(pubTables.rows.map((r) => r.tablename)).toEqual([
      'couples',
      'messages',
      'profiles',
      'schedules',
      'wishlists',
    ])
  })

  it('cleanly denies anon access on all tables without function permission errors', async () => {
    const coupleId = await setupMatchedCouple(db)
    await runAs(
      db,
      USER_A,
      `INSERT INTO schedules(couple_id, creator_id, title, start_datetime, end_datetime)
       VALUES ('${coupleId}', '${USER_A}', 'Private Date', NOW(), NOW())`
    )

    for (const table of ['profiles', 'couples', 'schedules', 'wishlists', 'anniversaries', 'messages']) {
      const res = await runAs(db, null, `SELECT * FROM ${table}`, 'anon')
      expect(res.ok).toBe(true)
      if (res.ok) expect(res.rows).toEqual([])
    }

    const anonInsert = await runAs(
      db,
      null,
      `INSERT INTO profiles(id, nickname) VALUES ('${USER_NO_PROFILE}', 'Anon')`,
      'anon'
    )
    expect(anonInsert.ok).toBe(false)

    const anonMatch = await runAs(db, null, `SELECT match_couple('ABC123')`, 'anon')
    expect(anonMatch.ok).toBe(false)
  })

  it('prevents infinite recursion and blocks third-party access, couple_id tampering, and stale-invite hijacking', async () => {
    await db.exec(SCHEMA_SQL)

    // User without a profile cannot create a couple or match
    const noProfileCreate = await runAs(
      db,
      USER_NO_PROFILE,
      `INSERT INTO couples(invite_code, partner_1_id) VALUES ('NOP123', '${USER_NO_PROFILE}')`
    )
    expect(noProfileCreate.ok).toBe(false)

    await runAs(db, USER_A, `INSERT INTO profiles(id, nickname) VALUES ('${USER_A}', 'Alice')`)
    await runAs(db, USER_B, `INSERT INTO profiles(id, nickname) VALUES ('${USER_B}', 'Bob')`)
    await runAs(db, USER_X, `INSERT INTO profiles(id, nickname) VALUES ('${USER_X}', 'Mallory')`)

    // Non-recursive SELECT works immediately
    const aSelf = await runAs<{ nickname: string }>(db, USER_A, `SELECT nickname FROM profiles WHERE id = '${USER_A}'`)
    expect(aSelf.ok).toBe(true)
    if (aSelf.ok) expect(aSelf.rows).toEqual([{ nickname: 'Alice' }])

    // Invalid invite_code format rejected on INSERT
    const badCode = await runAs(
      db,
      USER_A,
      `INSERT INTO couples(invite_code, partner_1_id) VALUES ('bad', '${USER_A}')`
    )
    expect(badCode.ok).toBe(false)

    // Future created_at on INSERT is clamped to NOW()
    const forgedFuture = await runAs<{ id: string; created_at: string }>(
      db,
      USER_A,
      `INSERT INTO couples(invite_code, partner_1_id, created_at)
       VALUES ('AAA111', '${USER_A}', '2099-01-01T00:00:00Z')
       RETURNING id, created_at`
    )
    expect(forgedFuture.ok).toBe(true)
    if (forgedFuture.ok) {
      expect(new Date(forgedFuture.rows[0].created_at).getUTCFullYear()).toBeLessThan(2099)
    }

    // Bob creates couple C2, then Alice joins Bob's C2 -> Alice's stale pending C1 ('AAA111') must be cleaned up
    const bobCouple = await runAs<{ id: string }>(
      db,
      USER_B,
      `INSERT INTO couples(invite_code, partner_1_id) VALUES ('BBB222', '${USER_B}') RETURNING id`
    )
    expect(bobCouple.ok).toBe(true)
    if (!bobCouple.ok) return
    const coupleId = bobCouple.rows[0].id

    // No-profile user cannot match
    const noProfileMatch = await runAs(db, USER_NO_PROFILE, `SELECT match_couple('BBB222')`)
    expect(noProfileMatch.ok).toBe(false)

    // Self-match blocked
    const selfMatch = await runAs(db, USER_B, `SELECT match_couple('BBB222')`)
    expect(selfMatch.ok).toBe(false)

    // Alice joins Bob's couple
    const aliceMatch = await runAs<{ match_couple: string }>(db, USER_A, `SELECT match_couple('BBB222')`)
    expect(aliceMatch.ok).toBe(true)
    if (aliceMatch.ok) expect(aliceMatch.rows[0].match_couple).toBe(coupleId)

    // Third party X cannot hijack Alice via her old pending invite code 'AAA111'
    const xHijackOldInvite = await runAs(db, USER_X, `SELECT match_couple('AAA111')`)
    expect(xHijackOldInvite.ok).toBe(false)

    // Already-matched user cannot match again
    const xOwnCouple = await runAs(
      db,
      USER_X,
      `INSERT INTO couples(invite_code, partner_1_id) VALUES ('XXX999', '${USER_X}')`
    )
    expect(xOwnCouple.ok).toBe(true)
    const aRematch = await runAs(db, USER_A, `SELECT match_couple('XXX999')`)
    expect(aRematch.ok).toBe(false)

    // Third party X cannot forge couple_id on INSERT or UPDATE
    const forgedProfileInsert = await runAs(
      db,
      USER_NO_PROFILE,
      `INSERT INTO profiles(id, nickname, couple_id) VALUES ('${USER_NO_PROFILE}', 'Fake', '${coupleId}')`
    )
    expect(forgedProfileInsert.ok).toBe(false)

    const xSelfJoin = await runAs(
      db,
      USER_X,
      `UPDATE profiles SET couple_id = '${coupleId}' WHERE id = '${USER_X}'`
    )
    expect(xSelfJoin.ok).toBe(false)

    // Alice can update own status_message, but cannot reset couple_id or tamper with couples metadata
    const aStatus = await runAs(
      db,
      USER_A,
      `UPDATE profiles SET status_message = 'Working' WHERE id = '${USER_A}' RETURNING status_message`
    )
    expect(aStatus.ok).toBe(true)

    const aResetCouple = await runAs(db, USER_A, `UPDATE profiles SET couple_id = NULL WHERE id = '${USER_A}'`)
    expect(aResetCouple.ok).toBe(false)

    const aTheme = await runAs(
      db,
      USER_A,
      `UPDATE couples SET theme_preference = '{"primary":"#000","secondary":"#fff"}'::jsonb WHERE id = '${coupleId}'`
    )
    expect(aTheme.ok).toBe(true)

    for (const tamperSql of [
      `UPDATE couples SET partner_2_id = '${USER_X}' WHERE id = '${coupleId}'`,
      `UPDATE couples SET partner_1_id = '${USER_X}' WHERE id = '${coupleId}'`,
      `UPDATE couples SET invite_code = 'NEW999' WHERE id = '${coupleId}'`,
      `UPDATE couples SET created_at = '2099-01-01T00:00:00Z' WHERE id = '${coupleId}'`,
    ]) {
      const res = await runAs(db, USER_A, tamperSql)
      expect(res.ok).toBe(false)
    }

    // Partners see each other's profiles; X sees only self and cannot see Bob/Alice's couple
    const aProfiles = await runAs<{ nickname: string }>(db, USER_A, `SELECT nickname FROM profiles ORDER BY nickname`)
    expect(aProfiles.ok).toBe(true)
    if (aProfiles.ok) expect(aProfiles.rows.map((r) => r.nickname)).toEqual(['Alice', 'Bob'])

    const xProfiles = await runAs<{ nickname: string }>(db, USER_X, `SELECT nickname FROM profiles`)
    expect(xProfiles.ok).toBe(true)
    if (xProfiles.ok) expect(xProfiles.rows.map((r) => r.nickname)).toEqual(['Mallory'])

    const xCouples = await runAs<{ id: string }>(db, USER_X, `SELECT id FROM couples WHERE id = '${coupleId}'`)
    expect(xCouples.ok).toBe(true)
    if (xCouples.ok) expect(xCouples.rows).toEqual([])
  })

  it('enforces isolation and ownership on schedules, wishlists, anniversaries, and messages', async () => {
    const coupleId = await setupMatchedCouple(db)

    // Schedules: SHARED visible/editable by both, PRIVATE only by creator, creator_id/couple_id immutable
    const shared = await runAs<{ id: string }>(
      db,
      USER_A,
      `INSERT INTO schedules(couple_id, creator_id, title, start_datetime, end_datetime, schedule_type)
       VALUES ('${coupleId}', '${USER_A}', 'Date Night', NOW(), NOW(), 'SHARED') RETURNING id`
    )
    expect(shared.ok).toBe(true)
    if (!shared.ok) return
    const sharedId = shared.rows[0].id

    const priv = await runAs<{ id: string }>(
      db,
      USER_A,
      `INSERT INTO schedules(couple_id, creator_id, title, start_datetime, end_datetime, schedule_type)
       VALUES ('${coupleId}', '${USER_A}', 'Secret Gift', NOW(), NOW(), 'PRIVATE') RETURNING id`
    )
    expect(priv.ok).toBe(true)
    if (!priv.ok) return
    const privId = priv.rows[0].id

    const bSchedules = await runAs<{ title: string }>(db, USER_B, `SELECT title FROM schedules`)
    expect(bSchedules.ok).toBe(true)
    if (bSchedules.ok) expect(bSchedules.rows).toEqual([{ title: 'Date Night' }])

    // Partner B can update SHARED schedule title, cannot flip it to PRIVATE, cannot edit A's PRIVATE, cannot change creator_id
    const bUpdateShared = await runAs(
      db,
      USER_B,
      `UPDATE schedules SET title = 'Dinner Date' WHERE id = '${sharedId}' RETURNING title`
    )
    expect(bUpdateShared.ok).toBe(true)

    const bFlipPrivate = await runAs(
      db,
      USER_B,
      `UPDATE schedules SET schedule_type = 'PRIVATE' WHERE id = '${sharedId}'`
    )
    expect(bFlipPrivate.ok).toBe(false)

    const bUpdatePrivate = await runAs(
      db,
      USER_B,
      `UPDATE schedules SET title = 'Hacked' WHERE id = '${privId}'`
    )
    expect(bUpdatePrivate.ok).toBe(true)
    if (bUpdatePrivate.ok) expect(bUpdatePrivate.affected).toBe(0)

    const bHijackCreator = await runAs(
      db,
      USER_B,
      `UPDATE schedules SET creator_id = '${USER_B}' WHERE id = '${sharedId}'`
    )
    expect(bHijackCreator.ok).toBe(false)

    // Only creator can delete schedule
    const bDeleteA = await runAs(db, USER_B, `DELETE FROM schedules WHERE id = '${sharedId}'`)
    expect(bDeleteA.ok).toBe(true)
    if (bDeleteA.ok) expect(bDeleteA.affected).toBe(0)

    const aDeleteOwn = await runAs(db, USER_A, `DELETE FROM schedules WHERE id = '${sharedId}'`)
    expect(aDeleteOwn.ok).toBe(true)
    if (aDeleteOwn.ok) expect(aDeleteOwn.affected).toBe(1)

    // Third party X blocked on schedules
    const xInsertSchedule = await runAs(
      db,
      USER_X,
      `INSERT INTO schedules(couple_id, creator_id, title, start_datetime, end_datetime)
       VALUES ('${coupleId}', '${USER_X}', 'Spam', NOW(), NOW())`
    )
    expect(xInsertSchedule.ok).toBe(false)

    // Wishlists: couple CRUD + creator_id/couple_id immutable; third party blocked
    const wish = await runAs<{ id: string }>(
      db,
      USER_A,
      `INSERT INTO wishlists(couple_id, creator_id, title, category)
       VALUES ('${coupleId}', '${USER_A}', 'Cafe', 'CAFE') RETURNING id`
    )
    expect(wish.ok).toBe(true)
    if (!wish.ok) return
    const wishId = wish.rows[0].id

    const bAgreeWish = await runAs(
      db,
      USER_B,
      `UPDATE wishlists SET agreed_by = ARRAY['${USER_B}'] WHERE id = '${wishId}'`
    )
    expect(bAgreeWish.ok).toBe(true)

    const bHijackWishCreator = await runAs(
      db,
      USER_B,
      `UPDATE wishlists SET creator_id = '${USER_B}' WHERE id = '${wishId}'`
    )
    expect(bHijackWishCreator.ok).toBe(false)

    const xWishInsert = await runAs(
      db,
      USER_X,
      `INSERT INTO wishlists(couple_id, creator_id, title) VALUES ('${coupleId}', '${USER_X}', 'X')`
    )
    expect(xWishInsert.ok).toBe(false)

    const xWishSelect = await runAs(db, USER_X, `SELECT * FROM wishlists`)
    expect(xWishSelect.ok).toBe(true)
    if (xWishSelect.ok) expect(xWishSelect.rows).toEqual([])

    const aDeleteWish = await runAs(db, USER_A, `DELETE FROM wishlists WHERE id = '${wishId}'`)
    expect(aDeleteWish.ok).toBe(true)
    if (aDeleteWish.ok) expect(aDeleteWish.affected).toBe(1)

    // Anniversaries: couple CRUD allowed; third party blocked
    const anniv = await runAs<{ id: string }>(
      db,
      USER_A,
      `INSERT INTO anniversaries(couple_id, title, anniversary_date)
       VALUES ('${coupleId}', '100 Days', '2026-04-01') RETURNING id`
    )
    expect(anniv.ok).toBe(true)
    if (!anniv.ok) return
    const annivId = anniv.rows[0].id

    const bReadAnniv = await runAs<{ title: string }>(db, USER_B, `SELECT title FROM anniversaries`)
    expect(bReadAnniv.ok).toBe(true)
    if (bReadAnniv.ok) expect(bReadAnniv.rows).toEqual([{ title: '100 Days' }])

    const bUpdateAnniv = await runAs(
      db,
      USER_B,
      `UPDATE anniversaries SET title = '100th Day' WHERE id = '${annivId}'`
    )
    expect(bUpdateAnniv.ok).toBe(true)

    const xReadAnniv = await runAs(db, USER_X, `SELECT * FROM anniversaries`)
    expect(xReadAnniv.ok).toBe(true)
    if (xReadAnniv.ok) expect(xReadAnniv.rows).toEqual([])

    const xInsertAnniv = await runAs(
      db,
      USER_X,
      `INSERT INTO anniversaries(couple_id, title, anniversary_date)
       VALUES ('${coupleId}', 'Fake', '2026-01-01')`
    )
    expect(xInsertAnniv.ok).toBe(false)

    const bDeleteAnniv = await runAs(db, USER_B, `DELETE FROM anniversaries WHERE id = '${annivId}'`)
    expect(bDeleteAnniv.ok).toBe(true)
    if (bDeleteAnniv.ok) expect(bDeleteAnniv.affected).toBe(1)

    // Messages: own or AI (NULL) allowed; partner impersonation & third party blocked
    const aMsg = await runAs(
      db,
      USER_A,
      `INSERT INTO messages(couple_id, sender_id, content) VALUES ('${coupleId}', '${USER_A}', 'Hi')`
    )
    expect(aMsg.ok).toBe(true)

    const aiMsg = await runAs(
      db,
      USER_A,
      `INSERT INTO messages(couple_id, sender_id, content) VALUES ('${coupleId}', NULL, 'AI')`
    )
    expect(aiMsg.ok).toBe(true)

    const aSpoof = await runAs(
      db,
      USER_A,
      `INSERT INTO messages(couple_id, sender_id, content) VALUES ('${coupleId}', '${USER_B}', 'Spoof')`
    )
    expect(aSpoof.ok).toBe(false)

    const xMsgInsert = await runAs(
      db,
      USER_X,
      `INSERT INTO messages(couple_id, sender_id, content) VALUES ('${coupleId}', '${USER_X}', 'Spam')`
    )
    expect(xMsgInsert.ok).toBe(false)

    const xMsgRead = await runAs(db, USER_X, `SELECT * FROM messages`)
    expect(xMsgRead.ok).toBe(true)
    if (xMsgRead.ok) expect(xMsgRead.rows).toEqual([])
  })

  it('rejects expired invite codes (>7 days) and ghost couples with NULL partner_1_id', async () => {
    await db.exec(SCHEMA_SQL)
    await runAs(db, USER_A, `INSERT INTO profiles(id, nickname) VALUES ('${USER_A}', 'Alice')`)
    await runAs(db, USER_B, `INSERT INTO profiles(id, nickname) VALUES ('${USER_B}', 'Bob')`)

    await db.exec(`
      INSERT INTO public.couples(invite_code, partner_1_id, created_at)
      VALUES ('OLD999', '${USER_A}', NOW() - INTERVAL '8 days');
      INSERT INTO public.couples(invite_code, partner_1_id)
      VALUES ('GHOST1', NULL);
    `)

    const expiredMatch = await runAs(db, USER_B, `SELECT match_couple('OLD999')`)
    expect(expiredMatch.ok).toBe(false)

    const ghostMatch = await runAs(db, USER_B, `SELECT match_couple('GHOST1')`)
    expect(ghostMatch.ok).toBe(false)
  })
})
