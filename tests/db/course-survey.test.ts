import { PGlite } from '@electric-sql/pglite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DAILY_COURSE_LIMIT, SWAPS_PER_RECOMMENDATION } from '@/domain/course/entities/CourseAnswers'
import { createTestDb, runAs, SCHEMA_SQL, USER_A, USER_B, USER_X } from './testDb'

const COUPLE = '10000000-0000-0000-0000-000000000001'
const CONSUME = `SELECT (consume_course_quota()->>'left')::INT AS left`
const save = (user: string, avoid = '고수') =>
  `INSERT INTO date_preferences(user_id, avoid) VALUES ('${user}', '${avoid}')
   ON CONFLICT (user_id) DO UPDATE SET avoid = EXCLUDED.avoid`

describe('date course survey', () => {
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

  const countSeenBy = async (user: string, table: string) => {
    const result = await runAs(db, user, `SELECT 1 FROM ${table}`)
    return result.ok ? result.rows.length : result.error
  }

  it('lets the couple read preferences and only their owner write them', async () => {
    expect(await runAs(db, USER_A, save(USER_A))).toMatchObject({ ok: true })
    expect(await runAs(db, USER_A, save(USER_A, '오이'))).toMatchObject({ ok: true })
    expect(await countSeenBy(USER_A, 'date_preferences')).toBe(1)
    expect(await countSeenBy(USER_B, 'date_preferences')).toBe(1)
    expect(await countSeenBy(USER_X, 'date_preferences')).toBe(0)

    expect(await runAs(db, USER_B, save(USER_A))).toMatchObject({ ok: false })
    expect(
      await runAs(db, USER_B, `UPDATE date_preferences SET avoid = 'x' WHERE user_id = '${USER_A}'`)
    ).toMatchObject({ ok: true, affected: 0 })
    expect(await runAs(db, null, 'SELECT 1 FROM date_preferences', 'anon')).toMatchObject({ ok: false })
  })

  it('does not show the preferences of people without a couple to each other', async () => {
    await db.exec(`UPDATE profiles SET couple_id = NULL`)
    await runAs(db, USER_A, save(USER_A))
    expect(await countSeenBy(USER_X, 'date_preferences')).toBe(0)
  })

  it('allows the daily limit per account and then refuses', async () => {
    const left: unknown[] = []
    for (let i = 0; i <= DAILY_COURSE_LIMIT + 1; i += 1) {
      const result = await runAs<{ left: number }>(db, USER_A, CONSUME)
      left.push(result.ok && result.rows[0].left)
    }
    expect(left).toEqual([2, 1, 0, -1, -1])
    expect(await runAs(db, USER_B, CONSUME)).toMatchObject({ rows: [{ left: DAILY_COURSE_LIMIT - 1 }] })
    expect(await countSeenBy(USER_A, 'course_usage')).toBe(1)
  })

  it('starts over the next day', async () => {
    await db.exec(`INSERT INTO course_usage VALUES
      ('${USER_A}', (NOW() AT TIME ZONE 'Asia/Seoul')::DATE - 1, ${DAILY_COURSE_LIMIT})`)
    expect(await runAs(db, USER_A, CONSUME)).toMatchObject({ rows: [{ left: DAILY_COURSE_LIMIT - 1 }] })
  })

  it.each([
    'UPDATE course_usage SET used_count = 0',
    `UPDATE course_usage SET swap_counts = '{0,0,0}'`,
    'DELETE FROM course_usage',
    'TRUNCATE course_usage',
    `INSERT INTO course_usage VALUES ('${USER_A}', '2030-01-01', -100)`,
  ])('refuses to change usage directly: %s', async (query) => {
    await runAs(db, USER_A, CONSUME)
    expect(await runAs(db, USER_A, query)).toMatchObject({ ok: false })
  })

  const swap = (number: number, daysAgo = 0) =>
    `SELECT consume_course_swap((NOW() AT TIME ZONE 'Asia/Seoul')::DATE - ${daysAgo}, ${number}) AS left`

  it('limits swaps for each recommendation on its own', async () => {
    await runAs(db, USER_A, CONSUME)
    await runAs(db, USER_A, CONSUME)
    const left: unknown[] = []
    for (let i = 0; i <= SWAPS_PER_RECOMMENDATION; i += 1) {
      const result = await runAs<{ left: number }>(db, USER_A, swap(1))
      left.push(result.ok && result.rows[0].left)
    }
    expect(left).toEqual([2, 1, 0, -1])
    expect(await runAs(db, USER_A, swap(2))).toMatchObject({ rows: [{ left: 2 }] })
    expect(
      await runAs<{ used_count: number; swap_counts: number[] }>(
        db,
        USER_A,
        `SELECT used_count, swap_counts FROM course_usage WHERE used_on = (NOW() AT TIME ZONE 'Asia/Seoul')::DATE`
      )
    ).toMatchObject({
      ok: true,
      rows: [{ used_count: 2, swap_counts: [3, 1, 0] }],
    })
    expect(await countSeenBy(USER_B, 'course_usage')).toBe(0)
  })

  it('has no swaps for recommendations that were not made, are old, or belong to others', async () => {
    await runAs(db, USER_A, CONSUME)
    await db.exec(`INSERT INTO course_usage(user_id, used_on, used_count) VALUES
      ('${USER_A}', (NOW() AT TIME ZONE 'Asia/Seoul')::DATE - 1, 1),
      ('${USER_A}', (NOW() AT TIME ZONE 'Asia/Seoul')::DATE - 2, 1)`)
    const none = { rows: [{ left: -1 }] }
    for (const number of [0, -1, 2, 99]) {
      expect(await runAs(db, USER_A, swap(number))).toMatchObject(none)
    }
    expect(await runAs(db, USER_B, swap(1))).toMatchObject(none)
    expect(await runAs(db, USER_A, swap(1, 2))).toMatchObject(none)
    expect(await runAs(db, USER_A, swap(1, 1))).toMatchObject({ rows: [{ left: 2 }] })
    expect(await runAs(db, null, swap(1), 'anon')).toMatchObject({ ok: false })
  })

  it('refuses to count for someone who is not signed in', async () => {
    expect(await runAs(db, null, CONSUME)).toMatchObject({ ok: false })
    expect(await runAs(db, null, CONSUME, 'anon')).toMatchObject({ ok: false })
  })

  it('stores custom other answers within 40 characters', async () => {
    expect(
      await runAs(
        db,
        USER_A,
        `INSERT INTO date_preferences(user_id, mood_other, food_other, budget_other, transport_other)
         VALUES ('${USER_A}', '빈티지한', '브런치', '3만 원 안쪽', '자전거')
         RETURNING mood_other, food_other, budget_other, transport_other`
      )
    ).toMatchObject({
      ok: true,
      rows: [
        {
          mood_other: '빈티지한',
          food_other: '브런치',
          budget_other: '3만 원 안쪽',
          transport_other: '자전거',
        },
      ],
    })
    expect(
      await runAs(
        db,
        USER_A,
        `UPDATE date_preferences SET mood_other = '${'가'.repeat(41)}' WHERE user_id = '${USER_A}'`
      )
    ).toMatchObject({ ok: false })
  })
})
