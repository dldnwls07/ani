import { PGlite } from '@electric-sql/pglite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createTestDb, runAs, SCHEMA_SQL, USER_A, USER_B, USER_X } from './testDb'

const COUPLE = '10000000-0000-0000-0000-000000000001'
const event = (title: string, day = 5, extra: object = {}) => ({
  title,
  start_datetime: `2027-01-0${day}T09:00:00Z`,
  end_datetime: `2027-01-0${day}T10:00:00Z`,
  is_all_day: false,
  ...extra,
})
const holiday = (dates: object = { start_date: '2027-01-05', end_date: '2027-01-06' }) => ({
  ...event('holiday'),
  is_all_day: true,
  ...dates,
})
const replace = (user: string, events: unknown) =>
  `SELECT replace_external_events('${user}', '${JSON.stringify(events)}'::jsonb)`

describe('events copied from a phone', () => {
  let db: PGlite

  beforeEach(async () => {
    db = await createTestDb()
    await db.exec(SCHEMA_SQL)
    await db.exec(`
      INSERT INTO couples(id, invite_code, partner_1_id, partner_2_id)
      VALUES ('${COUPLE}', 'ABC123', '${USER_A}', '${USER_B}');
      INSERT INTO profiles(id, nickname, couple_id)
      VALUES ('${USER_A}', 'A', '${COUPLE}'), ('${USER_B}', 'B', '${COUPLE}'), ('${USER_X}', 'X', NULL);
    `)
  })

  afterEach(async () => {
    await db.close()
  })

  const seenBy = async (user: string, role: 'authenticated' | 'anon' = 'authenticated') => {
    const result = await runAs<{ id: string; title: string }>(
      db,
      user,
      'SELECT id, title FROM external_events ORDER BY title',
      role
    )
    return result.ok ? result.rows : result.error
  }

  it('are seen by the couple and nobody else', async () => {
    expect(await runAs(db, USER_A, replace(USER_A, [event('dentist')]))).toMatchObject({ ok: true })
    expect(await seenBy(USER_A)).toMatchObject([{ title: 'dentist' }])
    expect(await seenBy(USER_B)).toMatchObject([{ title: 'dentist' }])
    expect(await seenBy(USER_X)).toEqual([])
    expect(await seenBy(USER_A, 'anon')).toMatch(/permission denied/)
  })

  it('are replaced at once, and what stays keeps its row', async () => {
    await runAs(db, USER_A, replace(USER_A, [event('a'), event('b'), event('b')]))
    const before = await seenBy(USER_A)
    expect(before).toHaveLength(2)
    await runAs(db, USER_B, replace(USER_B, [event('of B')]))
    await runAs(db, USER_A, replace(USER_A, [event('b'), event('c', 6)]))
    expect(await seenBy(USER_A)).toEqual([
      (before as unknown[])[1],
      { id: expect.any(String), title: 'c' },
      { id: expect.any(String), title: 'of B' },
    ])
    await runAs(db, USER_A, replace(USER_A, []))
    expect(await seenBy(USER_A)).toMatchObject([{ title: 'of B' }])
  })

  it('remember the days of an all-day event', async () => {
    await runAs(db, USER_A, replace(USER_A, [holiday()]))
    const { rows } = await db.query('SELECT start_date::TEXT, end_date::TEXT FROM external_events')
    expect(rows).toEqual([{ start_date: '2027-01-05', end_date: '2027-01-06' }])
  })

  it('can only be written by their owner, in their own couple', async () => {
    await runAs(db, USER_A, replace(USER_A, [event('a')]))
    for (const attempt of [
      runAs(db, USER_B, replace(USER_A, [])),
      runAs(db, USER_X, replace(USER_X, [event('x')])),
      runAs(db, USER_A, replace(USER_A, []), 'anon'),
      runAs(db, USER_A, `UPDATE external_events SET title = 'x'`),
      runAs(
        db,
        USER_X,
        `INSERT INTO external_events(user_id, couple_id, title, start_datetime, end_datetime, is_all_day)
         VALUES ('${USER_X}', '${COUPLE}', 'x', NOW(), NOW(), false)`
      ),
    ]) {
      expect(await attempt).toMatchObject({ ok: false })
    }
    expect(await runAs(db, USER_B, 'DELETE FROM external_events')).toMatchObject({ affected: 0 })
  })

  it('stores calendar colors, updates when color changes, and rejects invalid hex values', async () => {
    await runAs(db, USER_A, replace(USER_A, [event('work', 5, { color: '#34C759' })]))
    const first = await runAs<{ id: string; color: string | null }>(
      db,
      USER_B,
      'SELECT id, color FROM external_events'
    )
    expect(first).toMatchObject({ ok: true, rows: [{ color: '#34C759' }] })

    // Re-syncing the exact same color preserves the row id.
    await runAs(db, USER_A, replace(USER_A, [event('work', 5, { color: '#34C759' })]))
    const same = await runAs<{ id: string; color: string | null }>(
      db,
      USER_B,
      'SELECT id, color FROM external_events'
    )
    expect(same).toEqual(first)

    // Changing the color replaces the row with the new hex without needing UPDATE privileges.
    await runAs(db, USER_A, replace(USER_A, [event('work', 5, { color: '#7C3AED' })]))
    const changed = await runAs<{ id: string; color: string | null }>(
      db,
      USER_B,
      'SELECT id, color FROM external_events'
    )
    expect(changed).toMatchObject({ ok: true, rows: [{ color: '#7C3AED' }] })

    for (const badColor of ['BLUE', '#123', '#34c759', '#ZZZZZZ']) {
      expect(
        await runAs(db, USER_A, replace(USER_A, [event('bad', 5, { color: badColor })]))
      ).toMatchObject({ ok: false })
    }
  })

  it('keep what was there when one of them is not valid', async () => {
    await runAs(db, USER_A, replace(USER_A, [event('a')]))
    for (const bad of [
      [event('')],
      [event('x'.repeat(201))],
      [{ ...event('b'), end_datetime: '2026-01-01T00:00:00Z' }],
      { title: 'not a list' },
      [holiday({})],
      [holiday({ start_date: '2027-01-05', end_date: '2027-01-05' })],
      Array.from({ length: 2001 }, (_, index) => event(`e${index}`)),
    ]) {
      expect(await runAs(db, USER_A, replace(USER_A, bad))).toMatchObject({ ok: false })
    }
    expect(await seenBy(USER_A)).toMatchObject([{ title: 'a' }])
  })
})
