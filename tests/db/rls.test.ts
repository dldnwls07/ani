import type { PGlite } from '@electric-sql/pglite'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createTestDb, runAs, SCHEMA_SQL, USER_A, USER_B, USER_NO_PROFILE, USER_X } from './testDb'

const OK = { ok: true }
/** Refused by a policy, not by a typo in the statement. */
const DENIED = { ok: false, error: expect.stringContaining('row-level security') }
const refusedWith = (message: string) => ({ ok: false, error: expect.stringContaining(message) })

const FIRST_DAY = '2026-01-01'

/** Alice (A) and Bob (B) are a couple. Mallory (X) is somebody else with an account. */
describe('access rules', () => {
  let db: PGlite
  let coupleId: string

  const as = (user: string, sql: string) => runAs(db, user, sql)
  const insertSchedule = (creator: string, title: string, type = 'SHARED') =>
    as(
      creator,
      `INSERT INTO schedules(couple_id, creator_id, title, start_datetime, end_datetime, schedule_type)
       VALUES ('${coupleId}', '${creator}', '${title}', NOW(), NOW(), '${type}')`
    )
  const insertCouple = (creator: string, code: string) =>
    as(creator, `INSERT INTO couples(invite_code, partner_1_id, connection_date)
       VALUES ('${code}', '${creator}', '${FIRST_DAY}') RETURNING id`)
  const match = (user: string, code: string, day = FIRST_DAY) =>
    as(user, `SELECT match_couple('${code}', '${day}') AS id`)

  beforeEach(async () => {
    db = await createTestDb()
    await db.exec(SCHEMA_SQL)
    for (const [user, name] of [[USER_A, 'Alice'], [USER_B, 'Bob'], [USER_X, 'Mallory']]) {
      expect(await as(user, `INSERT INTO profiles(id, nickname) VALUES ('${user}', '${name}')`)).toMatchObject(OK)
    }
  })

  afterEach(async () => {
    await db.close()
  })

  describe('before anyone is matched', () => {
    it('shows people their own profile only', async () => {
      expect(await as(USER_A, 'SELECT nickname FROM profiles')).toMatchObject({ rows: [{ nickname: 'Alice' }] })
    })

    it('needs a profile to create a couple or to join one', async () => {
      await insertCouple(USER_B, 'BBB222')
      expect(await insertCouple(USER_NO_PROFILE, 'NOP123')).toMatchObject(DENIED)
      expect(await match(USER_NO_PROFILE, 'BBB222')).toMatchObject(refusedWith('프로필이 존재하지'))
    })

    it('refuses an invite code of the wrong shape', async () => {
      expect(await insertCouple(USER_A, 'bad')).toMatchObject({ ok: false, error: expect.stringMatching(/row-level security|check constraint/) })
    })

    it('does not let a client date an invite into the future', async () => {
      const created = await as(
        USER_A,
        `INSERT INTO couples(invite_code, partner_1_id, connection_date, created_at)
         VALUES ('AAA111', '${USER_A}', '${FIRST_DAY}', '2099-01-01T00:00:00Z') RETURNING created_at <= NOW() AS is_past`
      )
      expect(created).toMatchObject({ rows: [{ is_past: true }] })
    })

    it('does not match people with themselves', async () => {
      await insertCouple(USER_B, 'BBB222')
      expect(await match(USER_B, 'BBB222')).toMatchObject(refusedWith('본인이 생성한'))
    })

    it('forgets the unused invite of someone who joins another couple', async () => {
      await insertCouple(USER_A, 'AAA111')
      const bobs = await insertCouple(USER_B, 'BBB222')
      const joined = await match(USER_A, 'BBB222')
      expect(joined).toMatchObject(OK)
      expect(joined).toMatchObject({ rows: bobs.ok ? bobs.rows : [] })
      expect(await match(USER_X, 'AAA111')).toMatchObject(refusedWith('만료된 초대'))
    })

    it('matches only people who picked the same first day, which the creator can correct', async () => {
      await insertCouple(USER_A, 'AAA111')
      expect(await match(USER_B, 'AAA111', '2026-01-02')).toMatchObject(refusedWith('처음 만난 날이'))
      await as(USER_A, `UPDATE couples SET connection_date = '2026-01-02'`)
      expect(await match(USER_B, 'AAA111')).toMatchObject(refusedWith('처음 만난 날이'))
      expect(await match(USER_B, 'AAA111', '2026-01-02')).toMatchObject(OK)
    })

    it('has no way to match without a first day', async () => {
      expect(
        await as(USER_A, `INSERT INTO couples(invite_code, partner_1_id) VALUES ('NOD111', '${USER_A}')`)
      ).toMatchObject(DENIED)
      await db.exec(`INSERT INTO couples(invite_code, partner_1_id) VALUES ('AAA111', '${USER_A}')`)
      expect(await as(USER_B, `SELECT match_couple('AAA111')`)).toMatchObject(refusedWith('does not exist'))
      expect(await as(USER_B, `SELECT match_couple('AAA111', NULL)`)).toMatchObject(refusedWith('처음 만난 날이'))
      expect(await match(USER_B, 'AAA111')).toMatchObject(refusedWith('처음 만난 날이'))
    })

    it('lets only its creator throw away an unused invite', async () => {
      await insertCouple(USER_A, 'AAA111')
      expect(await as(USER_B, 'DELETE FROM couples RETURNING id')).toMatchObject({ ok: true, rows: [] })
      expect(await as(USER_A, 'DELETE FROM couples RETURNING invite_code')).toMatchObject({
        rows: [{ invite_code: 'AAA111' }],
      })
      expect(await insertCouple(USER_A, 'AAA222')).toMatchObject(OK)
    })

    it('refuses expired invites and couples without an owner', async () => {
      await db.exec(`
        INSERT INTO public.couples(invite_code, partner_1_id, created_at)
        VALUES ('OLD999', '${USER_A}', NOW() - INTERVAL '6 minutes');
        INSERT INTO public.couples(invite_code, partner_1_id) VALUES ('GHOST1', NULL);
      `)
      expect(await match(USER_B, 'OLD999')).toMatchObject(refusedWith('만료된 초대'))
      expect(await match(USER_B, 'GHOST1')).toMatchObject(refusedWith('만료된 초대'))
    })
  })

  describe('once matched', () => {
    beforeEach(async () => {
      const created = await insertCouple(USER_A, 'ABC123')
      if (!created.ok) throw new Error(created.error)
      coupleId = String(created.rows[0].id)
      expect(await match(USER_B, 'ABC123')).toMatchObject(OK)
    })

    it('keeps the data when schema.sql runs again, and publishes the synced tables', async () => {
      expect(await insertSchedule(USER_A, 'Keep Me')).toMatchObject(OK)
      await db.exec(SCHEMA_SQL)
      expect(await as(USER_B, 'SELECT title FROM schedules')).toMatchObject({ rows: [{ title: 'Keep Me' }] })

      const { rows } = await db.query(
        `SELECT tablename FROM pg_publication_tables WHERE pubname = 'supabase_realtime' ORDER BY tablename`
      )
      expect(rows).toEqual(
        ['anniversaries', 'couples', 'external_events', 'messages', 'profiles', 'schedules', 'wishlists'].map((tablename) => ({ tablename }))
      )
    })

    it('repairs rows from before the constraints instead of failing on them', async () => {
      await db.exec(`
        ALTER TABLE schedules DROP CONSTRAINT schedules_type_check, DROP CONSTRAINT schedules_times_check,
          ALTER COLUMN is_all_day DROP NOT NULL;
        ALTER TABLE wishlists DROP CONSTRAINT wishlists_category_check;
        INSERT INTO schedules(couple_id, creator_id, title, start_datetime, end_datetime, schedule_type, is_all_day)
        VALUES ('${coupleId}', '${USER_A}', 'Old', '2027-01-05T12:00Z', '2027-01-05T11:00Z', 'SECRET', NULL);
        INSERT INTO wishlists(couple_id, creator_id, title, category) VALUES ('${coupleId}', '${USER_A}', 'Old', 'HOTEL');
      `)
      await db.exec(SCHEMA_SQL)
      const schedules = 'SELECT schedule_type, is_all_day, end_datetime = start_datetime AS is_instant FROM schedules'
      expect((await db.query(schedules)).rows).toEqual([
        { schedule_type: 'PRIVATE', is_all_day: false, is_instant: true },
      ])
      expect((await db.query('SELECT category FROM wishlists')).rows).toEqual([{ category: 'ETC' }])
    })

    it('shows visitors without a login nothing, and lets them do nothing', async () => {
      await insertSchedule(USER_A, 'Date Night')
      for (const table of ['profiles', 'couples', 'schedules', 'wishlists', 'anniversaries', 'messages']) {
        expect(await runAs(db, null, `SELECT * FROM ${table}`, 'anon')).toMatchObject({ ok: true, rows: [] })
      }
      const insert = `INSERT INTO profiles(id, nickname) VALUES ('${USER_NO_PROFILE}', 'Anon')`
      expect(await runAs(db, null, insert, 'anon')).toMatchObject(DENIED)
      expect(await runAs(db, null, `SELECT match_couple('ABC123', '${FIRST_DAY}')`, 'anon')).toMatchObject(
        refusedWith('permission denied')
      )
    })

    it('does not let anyone delete a couple, even after losing the partner', async () => {
      expect(await as(USER_A, 'DELETE FROM couples RETURNING id')).toMatchObject({ ok: true, rows: [] })
      await db.exec(`UPDATE couples SET partner_2_id = NULL`)
      expect(await as(USER_A, 'DELETE FROM couples RETURNING id')).toMatchObject({ ok: true, rows: [] })
    })

    it('does not match someone twice', async () => {
      expect(await insertCouple(USER_X, 'XXX999')).toMatchObject(OK)
      expect(await match(USER_A, 'XXX999')).toMatchObject(refusedWith('이미 커플에'))
      expect(await match(USER_A, 'XXX999', '2026-09-09')).toMatchObject(refusedWith('이미 커플에'))
    })

    it('shows partners each other, and outsiders neither them nor the couple', async () => {
      expect(await as(USER_A, 'SELECT nickname FROM profiles ORDER BY nickname')).toMatchObject({
        rows: [{ nickname: 'Alice' }, { nickname: 'Bob' }],
      })
      expect(await as(USER_X, 'SELECT nickname FROM profiles')).toMatchObject({ rows: [{ nickname: 'Mallory' }] })
      expect(await as(USER_X, 'SELECT id FROM couples')).toMatchObject({ ok: true, rows: [] })
    })

    it('lets nobody put themselves into a couple or out of it', async () => {
      const forged = `INSERT INTO profiles(id, nickname, couple_id) VALUES ('${USER_NO_PROFILE}', 'Fake', '${coupleId}')`
      expect(await as(USER_NO_PROFILE, forged)).toMatchObject(DENIED)
      const join = `UPDATE profiles SET couple_id = '${coupleId}' WHERE id = '${USER_X}'`
      expect(await as(USER_X, join)).toMatchObject(refusedWith('profile couple_id'))
      const leave = `UPDATE profiles SET couple_id = NULL WHERE id = '${USER_A}'`
      expect(await as(USER_A, leave)).toMatchObject(refusedWith('profile couple_id'))
    })

    it('lets partners change their status and the theme', async () => {
      const status = `UPDATE profiles SET status_message = 'Working' WHERE id = '${USER_A}'`
      expect(await as(USER_A, status)).toMatchObject({ ok: true, affected: 1 })
      const theme = `UPDATE couples SET theme_preference = '{"primary":"#000","secondary":"#fff"}' WHERE id = '${coupleId}'`
      expect(await as(USER_A, theme)).toMatchObject({ ok: true, affected: 1 })
    })

    it.each([
      ['partner_1_id', USER_X],
      ['partner_2_id', USER_X],
      ['invite_code', 'NEW999'],
      ['created_at', '2099-01-01T00:00:00Z'],
    ])('does not let partners change %s of the couple', async (column, value) => {
      const tamper = `UPDATE couples SET ${column} = '${value}' WHERE id = '${coupleId}'`
      expect(await as(USER_A, tamper)).toMatchObject(refusedWith('couple membership'))
    })

    describe('schedules', () => {
      beforeEach(async () => {
        expect(await insertSchedule(USER_A, 'Date Night')).toMatchObject(OK)
        expect(await insertSchedule(USER_A, 'Secret Gift', 'PRIVATE')).toMatchObject(OK)
      })

      it('hides private ones from the partner, who cannot change them either', async () => {
        expect(await as(USER_B, 'SELECT title FROM schedules')).toMatchObject({ rows: [{ title: 'Date Night' }] })
        const edit = `UPDATE schedules SET title = 'Hacked' WHERE title = 'Secret Gift'`
        expect(await as(USER_B, edit)).toMatchObject({ ok: true, affected: 0 })
      })

      it('lets the partner edit a shared one, but not take it over or hide it', async () => {
        const update = (change: string) => as(USER_B, `UPDATE schedules SET ${change} WHERE title = 'Date Night'`)
        expect(await update(`description = 'Dinner'`)).toMatchObject({ ok: true, affected: 1 })
        expect(await update(`schedule_type = 'PRIVATE'`)).toMatchObject(DENIED)
        expect(await update(`creator_id = '${USER_B}'`)).toMatchObject(refusedWith('record creator'))
      })

      it('lets only the creator delete one', async () => {
        const remove = `DELETE FROM schedules WHERE title = 'Date Night'`
        expect(await as(USER_B, remove)).toMatchObject({ ok: true, affected: 0 })
        expect(await as(USER_A, remove)).toMatchObject({ ok: true, affected: 1 })
      })

      it('keeps outsiders out', async () => {
        expect(await insertSchedule(USER_X, 'Spam')).toMatchObject(DENIED)
        expect(await as(USER_X, 'SELECT * FROM schedules')).toMatchObject({ ok: true, rows: [] })
      })
    })

    it('shares the wishlist between partners, without letting them take over a wish', async () => {
      const insert = (user: string) =>
        as(user, `INSERT INTO wishlists(couple_id, creator_id, title) VALUES ('${coupleId}', '${user}', 'Cafe')`)
      expect(await insert(USER_A)).toMatchObject(OK)
      expect(await as(USER_B, `UPDATE wishlists SET agreed_by = ARRAY['${USER_B}']`)).toMatchObject({ affected: 1 })
      expect(await as(USER_B, `UPDATE wishlists SET creator_id = '${USER_B}'`)).toMatchObject(refusedWith('record creator'))
      expect(await insert(USER_X)).toMatchObject(DENIED)
      expect(await as(USER_X, 'SELECT * FROM wishlists')).toMatchObject({ ok: true, rows: [] })
      expect(await as(USER_A, 'DELETE FROM wishlists')).toMatchObject({ ok: true, affected: 1 })
    })

    it('shares anniversaries between partners only', async () => {
      const insert = (user: string) =>
        as(user, `INSERT INTO anniversaries(couple_id, title, anniversary_date) VALUES ('${coupleId}', '100 Days', '2026-04-01')`)
      expect(await insert(USER_A)).toMatchObject(OK)
      expect(await as(USER_B, 'SELECT title FROM anniversaries')).toMatchObject({ rows: [{ title: '100 Days' }] })
      expect(await as(USER_B, `UPDATE anniversaries SET title = '100th Day'`)).toMatchObject({ affected: 1 })
      expect(await insert(USER_X)).toMatchObject(DENIED)
      expect(await as(USER_X, 'SELECT * FROM anniversaries')).toMatchObject({ ok: true, rows: [] })
      expect(await as(USER_B, 'DELETE FROM anniversaries')).toMatchObject({ ok: true, affected: 1 })
    })

    it('lets people write messages as themselves or the AI, never as the partner', async () => {
      const send = (user: string, sender: string | null) =>
        as(user, `INSERT INTO messages(couple_id, sender_id, content) VALUES ('${coupleId}', ${sender ? `'${sender}'` : 'NULL'}, 'Hi')`)
      expect(await send(USER_A, USER_A)).toMatchObject(OK)
      expect(await send(USER_A, null)).toMatchObject(OK)
      expect(await send(USER_A, USER_B)).toMatchObject(DENIED)
      expect(await send(USER_X, USER_X)).toMatchObject(DENIED)
      expect(await as(USER_X, 'SELECT * FROM messages')).toMatchObject({ ok: true, rows: [] })
    })

    it.each([
      ['schedules_type_check', `INSERT INTO schedules(couple_id, creator_id, title, start_datetime, end_datetime, schedule_type) VALUES ($C, $A, 'x', NOW(), NOW(), 'SECRET')`],
      ['schedules_times_check', `INSERT INTO schedules(couple_id, creator_id, title, start_datetime, end_datetime) VALUES ($C, $A, 'x', NOW(), NOW() - INTERVAL '1 minute')`],
      ['wishlists_category_check', `INSERT INTO wishlists(couple_id, creator_id, title, category) VALUES ($C, $A, 'x', 'HOTEL')`],
      ['messages_type_check', `INSERT INTO messages(couple_id, sender_id, content, message_type) VALUES ($C, $A, 'x', 'VIDEO')`],
      ['is_all_day', `INSERT INTO schedules(couple_id, creator_id, title, start_datetime, end_datetime, is_all_day) VALUES ($C, $A, 'x', NOW(), NOW(), NULL)`],
      ['is_recurring', `INSERT INTO anniversaries(couple_id, title, anniversary_date, is_recurring) VALUES ($C, 'x', NOW(), NULL)`],
      ['agreed_by', `INSERT INTO wishlists(couple_id, creator_id, title, agreed_by) VALUES ($C, $A, 'x', NULL)`],
      ['profiles_preferred_map_check', `UPDATE profiles SET preferred_map = 'GOOGLE' WHERE id = $A`],
    ])('stores nothing the apps cannot read: %s', async (rule, sql) => {
      const statement = sql.replace('$C', `'${coupleId}'`).replace('$A', `'${USER_A}'`)
      expect(await as(USER_A, statement)).toMatchObject(refusedWith(rule))
    })

    it('lets users update their own preferred map only', async () => {
      expect(await as(USER_A, `UPDATE profiles SET preferred_map = 'KAKAO' WHERE id = '${USER_A}'`)).toMatchObject({
        ok: true,
        affected: 1,
      })
      expect(await as(USER_B, `UPDATE profiles SET preferred_map = 'NAVER' WHERE id = '${USER_A}'`)).toMatchObject({
        ok: true,
        affected: 0,
      })
      expect(await as(USER_A, `UPDATE profiles SET preferred_map = NULL WHERE id = '${USER_A}'`)).toMatchObject({
        ok: true,
        affected: 1,
      })
    })
  })
})
