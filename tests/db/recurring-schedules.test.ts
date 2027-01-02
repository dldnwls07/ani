import fs from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { parseRecurrenceRule } from '@/domain/schedule/utils/recurrence'
import { createTestDb, runAs, SCHEMA_SQL, USER_A, USER_B } from './testDb'

const MIGRATIONS = path.resolve(__dirname, '../../supabase/migrations')
const COUPLE = '10000000-0000-0000-0000-000000000001'
const SERIES = '20000000-0000-0000-0000-000000000001'

const insertSeries = (type: string) => `
  INSERT INTO schedules(id, couple_id, creator_id, title, start_datetime, end_datetime,
                        schedule_type, recurrence_rule, time_zone)
  VALUES ('${SERIES}', '${COUPLE}', '${USER_A}', 'series', '2026-12-29T10:00Z', '2026-12-29T11:00Z',
          '${type}', 'FREQ=WEEKLY', 'Asia/Seoul')`

const insertOccurrence = (creator: string, day: string, cancelled = false, type = 'SHARED') => `
  INSERT INTO schedules(couple_id, creator_id, title, start_datetime, end_datetime, schedule_type,
                        recurring_schedule_id, original_date, is_cancelled)
  VALUES ('${COUPLE}', '${creator}', 'occurrence', '2027-01-05T12:00Z', '2027-01-05T13:00Z', '${type}',
          '${SERIES}', '${day}', ${cancelled})
  RETURNING schedule_type`

describe('recurring schedules', () => {
  let db: PGlite

  beforeEach(async () => {
    db = await createTestDb()
    await db.exec(SCHEMA_SQL)
    await db.exec(`
      INSERT INTO couples(id, invite_code, partner_1_id, partner_2_id)
      VALUES ('${COUPLE}', 'ABC123', '${USER_A}', '${USER_B}');
      INSERT INTO profiles(id, nickname, couple_id)
      VALUES ('${USER_A}', 'A', '${COUPLE}'), ('${USER_B}', 'B', '${COUPLE}');
    `)
  })

  afterEach(async () => {
    await db.close()
  })

  const titlesSeenBy = async (user: string) => {
    const result = await runAs<{ title: string }>(db, user, 'SELECT title FROM schedules')
    return result.ok ? result.rows.map((row) => row.title).sort() : result.error
  }

  it('is part of schema.sql word for word', () => {
    for (const file of fs.readdirSync(MIGRATIONS)) {
      expect(SCHEMA_SQL).toContain(fs.readFileSync(path.join(MIGRATIONS, file), 'utf8'))
    }
  })

  it('indexes schedules by couple and start time', async () => {
    const result = await db.query<{ indexdef: string }>(
      `SELECT indexdef FROM pg_indexes WHERE tablename = 'schedules' AND indexname = 'schedules_couple_start_idx'`
    )
    expect(result.rows).toEqual([
      {
        indexdef: expect.stringContaining('(couple_id, start_datetime)'),
      },
    ])
  })

  it('stores only the colors the app can show', async () => {
    await runAs(db, USER_A, insertSeries('SHARED'))
    const paint = (color: string) =>
      runAs(db, USER_B, `UPDATE schedules SET color = '${color}' WHERE id = '${SERIES}' RETURNING color`)
    expect(await paint('BLUE')).toMatchObject({ ok: true, rows: [{ color: 'BLUE' }] })
    expect(await paint('#123456')).toMatchObject({ ok: true, rows: [{ color: '#123456' }] })
    expect(await paint('#FF3B30')).toMatchObject({ ok: true, rows: [{ color: '#FF3B30' }] })
    for (const invalid of ['RED', '#123', '#12345a', '#GGGGGG', '#12345678']) {
      expect(await paint(invalid)).toMatchObject({ ok: false })
    }
  })

  it('accepts exactly the rules the app can read', async () => {
    await runAs(db, USER_A, insertSeries('SHARED'))
    const values = [
      'FREQ=DAILY',
      'FREQ=WEEKLY;INTERVAL=2;UNTIL=20271231',
      'FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=10',
      'FREQ=MONTHLY;INTERVAL=3;BYDAY=-1FR',
      'FREQ=DAILY;BYDAY=MO',
      'FREQ=WEEKLY;BYDAY=2MO',
      'FREQ=WEEKLY;BYDAY=XX',
      'FREQ=MONTHLY;BYDAY=SA',
      'FREQ=MONTHLY;BYDAY=5SA',
      'FREQ=DAILY;COUNT=0',
      'FREQ=DAILY;UNTIL=20270101;COUNT=3',
    ]
    for (const value of values) {
      const { ok } = await runAs(
        db,
        USER_A,
        `UPDATE schedules SET recurrence_rule = '${value}' WHERE id = '${SERIES}'`
      )
      expect([value, ok]).toEqual([value, parseRecurrenceRule(value) !== null])
    }
  })

  it('gives an occurrence the privacy of its series, whatever the client sends', async () => {
    expect(await runAs(db, USER_A, insertSeries('PRIVATE'))).toMatchObject({ ok: true })
    const occurrence = await runAs(db, USER_A, insertOccurrence(USER_A, '2027-01-05'))
    expect(occurrence).toMatchObject({ ok: true, rows: [{ schedule_type: 'PRIVATE' }] })
    await runAs(db, USER_A, `UPDATE schedules SET schedule_type = 'SHARED' WHERE title = 'occurrence'`)
    expect(await titlesSeenBy(USER_B)).toEqual([])

    const attached = await runAs(db, USER_B, insertOccurrence(USER_B, '2027-01-12'))
    expect(attached).toMatchObject({ ok: false, error: expect.stringContaining('not found') })
  })

  it('shares the occurrences together with their series', async () => {
    await runAs(db, USER_A, insertSeries('PRIVATE'))
    await runAs(db, USER_A, insertOccurrence(USER_A, '2027-01-05'))
    const shared = await runAs(
      db,
      USER_A,
      `UPDATE schedules SET schedule_type = 'SHARED' WHERE id = '${SERIES}'`
    )
    expect(shared).toMatchObject({ ok: true })
    expect(await titlesSeenBy(USER_B)).toEqual(['occurrence', 'series'])
  })

  it('lets both partners edit an occurrence but only the creator cancel one', async () => {
    await runAs(db, USER_A, insertSeries('SHARED'))
    expect(await runAs(db, USER_B, insertOccurrence(USER_B, '2027-01-05'))).toMatchObject({ ok: true })
    expect(await runAs(db, USER_B, insertOccurrence(USER_B, '2027-01-12', true))).toMatchObject({ ok: false })
    const cancelOwnEdit = `UPDATE schedules SET is_cancelled = TRUE WHERE original_date = '2027-01-05'`
    expect(await runAs(db, USER_B, cancelOwnEdit)).toMatchObject({ ok: false })
    expect(await runAs(db, USER_A, cancelOwnEdit)).toMatchObject({ ok: true, affected: 1 })
    expect(await runAs(db, USER_A, insertOccurrence(USER_A, '2027-01-12', true))).toMatchObject({ ok: true })
    expect(await runAs(db, USER_A, insertOccurrence(USER_A, '2027-01-12'))).toMatchObject({ ok: false })

    await runAs(db, USER_A, `DELETE FROM schedules WHERE id = '${SERIES}'`)
    expect(await titlesSeenBy(USER_A)).toEqual([])
  })

  it('adds occurrences only to a schedule that repeats', async () => {
    await runAs(db, USER_A, insertSeries('SHARED'))
    await runAs(db, USER_A, insertOccurrence(USER_A, '2027-01-05'))
    await runAs(db, USER_A, `UPDATE schedules SET recurrence_rule = NULL WHERE id = '${SERIES}'`)
    const added = await runAs(db, USER_A, insertOccurrence(USER_A, '2027-01-12'))
    expect(added).toMatchObject({ ok: false, error: expect.stringContaining('not found') })

    // The occurrence from before still follows its schedule.
    const hide = `UPDATE schedules SET schedule_type = 'PRIVATE' WHERE id = '${SERIES}'`
    expect(await runAs(db, USER_A, hide)).toMatchObject({ ok: true, affected: 1 })
    expect(await titlesSeenBy(USER_B)).toEqual([])
  })

  it('rejects rules and dates the app cannot read', async () => {
    await runAs(db, USER_A, insertSeries('SHARED'))
    const set = (change: string) =>
      runAs(db, USER_A, `UPDATE schedules SET ${change} WHERE id = '${SERIES}'`)
    expect(await set(`recurrence_rule = 'FREQ=SECONDLY'`)).toMatchObject({ ok: false })
    expect(await set(`time_zone = NULL`)).toMatchObject({ ok: false })
    expect(await set(`attendee = 'ANYONE'`)).toMatchObject({ ok: false })
    expect(await set(`start_date = '2026-12-29', end_date = '2026-12-30'`)).toMatchObject({ ok: false })
    expect(
      (await set(`is_all_day = TRUE, start_date = '2026-12-29', end_date = '2026-12-30'`)).ok
    ).toBe(true)
    expect(await set(`is_cancelled = TRUE`)).toMatchObject({ ok: false })
  })
})
