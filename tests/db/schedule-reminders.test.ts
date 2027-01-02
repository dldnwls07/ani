import { PGlite } from '@electric-sql/pglite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createTestDb, runAs, SCHEMA_SQL, USER_A, USER_B, USER_X } from './testDb'

const COUPLE = '10000000-0000-0000-0000-000000000001'
const SHARED = '20000000-0000-0000-0000-000000000001'
const SECRET = '20000000-0000-0000-0000-000000000002'

const save = (user: string, schedule: string, minutes = 10) =>
  `INSERT INTO schedule_reminders(user_id, schedule_id, minutes_before)
   VALUES ('${user}', '${schedule}', ${minutes})
   ON CONFLICT (user_id, schedule_id) DO UPDATE SET minutes_before = EXCLUDED.minutes_before`

describe('schedule reminders', () => {
  let db: PGlite

  beforeEach(async () => {
    db = await createTestDb()
    await db.exec(SCHEMA_SQL)
    await db.exec(`
      INSERT INTO couples(id, invite_code, partner_1_id, partner_2_id)
      VALUES ('${COUPLE}', 'ABC123', '${USER_A}', '${USER_B}');
      INSERT INTO profiles(id, nickname, couple_id)
      VALUES ('${USER_A}', 'A', '${COUPLE}'), ('${USER_B}', 'B', '${COUPLE}'), ('${USER_X}', 'X', NULL);
      INSERT INTO schedules(id, couple_id, creator_id, title, start_datetime, end_datetime, schedule_type)
      VALUES ('${SHARED}', '${COUPLE}', '${USER_A}', 'dinner', '2027-01-05T09:00Z', '2027-01-05T10:00Z', 'SHARED'),
             ('${SECRET}', '${COUPLE}', '${USER_A}', 'gift', '2027-01-05T09:00Z', '2027-01-05T10:00Z', 'PRIVATE');
    `)
  })

  afterEach(async () => {
    await db.close()
  })

  const countSeenBy = async (user: string) => {
    const result = await runAs(db, user, 'SELECT 1 FROM schedule_reminders')
    return result.ok ? result.rows.length : result.error
  }

  it('are set, changed and seen only by their owner', async () => {
    expect(await runAs(db, USER_B, save(USER_B, SHARED))).toMatchObject({ ok: true })
    expect(await runAs(db, USER_B, save(USER_B, SHARED, 30))).toMatchObject({ ok: true })
    expect(await countSeenBy(USER_B)).toBe(1)
    expect(await countSeenBy(USER_A)).toBe(0)
    expect(await runAs(db, USER_A, save(USER_B, SHARED))).toMatchObject({ ok: false })
    expect(await runAs(db, USER_A, 'DELETE FROM schedule_reminders')).toMatchObject({ affected: 0 })
    expect(await runAs(db, USER_B, 'DELETE FROM schedule_reminders')).toMatchObject({ affected: 1 })
  })

  it('need a schedule the person can see', async () => {
    expect(await runAs(db, USER_A, save(USER_A, SECRET))).toMatchObject({ ok: true })
    expect(await runAs(db, USER_B, save(USER_B, SECRET))).toMatchObject({ ok: false })
    expect(await runAs(db, USER_X, save(USER_X, SHARED))).toMatchObject({ ok: false })
    await runAs(db, USER_B, save(USER_B, SHARED))
    expect(
      await runAs(db, USER_B, `UPDATE schedule_reminders SET schedule_id = '${SECRET}'`)
    ).toMatchObject({ ok: false })
  })

  it('go away with the schedule and stay within four weeks', async () => {
    await runAs(db, USER_B, save(USER_B, SHARED))
    await db.exec(`DELETE FROM schedules WHERE id = '${SHARED}'`)
    expect(await countSeenBy(USER_B)).toBe(0)
    expect(await runAs(db, USER_A, save(USER_A, SECRET, -1))).toMatchObject({ ok: false })
    expect(await runAs(db, USER_A, save(USER_A, SECRET, 40321))).toMatchObject({ ok: false })
  })
})
