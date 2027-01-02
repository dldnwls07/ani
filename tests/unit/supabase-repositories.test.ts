import { createClient } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { change, query, toUserMessage } from '@/infrastructure/supabase/query'
import { SupabaseCoupleRepository } from '@/infrastructure/supabase/repositories/SupabaseCoupleRepository'
import { SupabaseScheduleRepository } from '@/infrastructure/supabase/repositories/SupabaseScheduleRepository'
import { SupabaseUserRepository } from '@/infrastructure/supabase/repositories/SupabaseUserRepository'
import { SupabaseWishlistRepository } from '@/infrastructure/supabase/repositories/SupabaseWishlistRepository'

interface Call {
  method: string
  params: URLSearchParams
  body: Record<string, unknown> | null
}

/** A real client whose requests are answered by `answer`, so the PostgREST query itself is tested. */
function clientWith(answer: (call: Call) => Response) {
  const calls: Call[] = []
  const client = createClient('https://db.example.com', 'anon-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const call = {
          method: init?.method ?? 'GET',
          params: new URL(String(input)).searchParams,
          body: init?.body ? JSON.parse(String(init.body)) : null,
        }
        calls.push(call)
        return answer(call)
      },
    },
  })
  return { client, calls, sent: (method: string) => calls.filter((call) => call.method === method) }
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('agreeing on a wish', () => {
  /** The partner changes the list `conflicts` times between a read and the write after it. */
  function wishAgreedBy(initial: string[] | null, conflicts = 0) {
    let agreedBy = initial
    return clientWith(({ method, params, body }) => {
      if (method === 'GET') return Response.json([{ agreed_by: agreedBy }])
      if (conflicts > 0) {
        conflicts -= 1
        agreedBy = [...(agreedBy ?? []), `partner${conflicts}`]
      }
      const expected = agreedBy === null ? 'is.null' : `eq.{${agreedBy.join(',')}}`
      if (params.get('agreed_by') !== expected) return Response.json([])
      agreedBy = (body as { agreed_by: string[] }).agreed_by
      return Response.json([{ id: 'wish' }])
    })
  }

  it.each([
    ['adds to the list', ['partner'], true, ['partner', 'me']],
    ['starts a list', null, true, ['me']],
    ['removes only that person', ['partner', 'me'], false, ['partner']],
  ])('%s', async (_name, before, agrees, after) => {
    const { client } = wishAgreedBy(before)
    const result = await new SupabaseWishlistRepository(client).setAgreement('wish', 'me', agrees)
    expect(result).toEqual({ data: after, error: null })
  })

  it('reads again when the partner was faster, and keeps their choice', async () => {
    const { client, sent } = wishAgreedBy([], 1)
    const result = await new SupabaseWishlistRepository(client).setAgreement('wish', 'me', true)
    expect(result).toEqual({ data: ['partner0', 'me'], error: null })
    expect(sent('PATCH')).toHaveLength(2)
  })

  it('gives up after three conflicts', async () => {
    const { client, sent } = wishAgreedBy([], 9)
    const result = await new SupabaseWishlistRepository(client).setAgreement('wish', 'me', true)
    expect(result).toMatchObject({ data: null, error: expect.stringContaining('동시에 변경') })
    expect(sent('PATCH')).toHaveLength(3)
  })

  it('says so when the wish is gone', async () => {
    const { client, sent } = clientWith(() => Response.json([]))
    const result = await new SupabaseWishlistRepository(client).setAgreement('wish', 'me', true)
    expect(result.error).toBe('삭제된 장소입니다.')
    expect(sent('PATCH')).toEqual([])
  })
})

describe('creating a profile', () => {
  const PROFILE = { id: 'me', nickname: 'Alex', created_at: '2027-01-01T00:00:00Z' }
  const input = { id: 'me', email: 'a@example.com', nickname: 'Alex' }
  const failure = (code: string, status: number) => Response.json({ code, message: 'raw detail' }, { status })

  it('uses the one another device created in the meantime', async () => {
    let exists = false
    const { client } = clientWith(({ method }) => {
      if (method === 'GET') return Response.json(exists ? [PROFILE] : [])
      exists = true
      return failure('23505', 409)
    })
    const result = await new SupabaseUserRepository(client).ensureProfile(input)
    expect(result.data).toMatchObject({ id: 'me', nickname: 'Alex', email: 'a@example.com' })
  })

  it('reports the failure when there is still none, without the raw error', async () => {
    const { client } = clientWith(({ method }) => (method === 'GET' ? Response.json([]) : failure('42501', 403)))
    const result = await new SupabaseUserRepository(client).ensureProfile(input)
    expect(result).toEqual({ data: null, error: '이 작업을 할 수 있는 권한이 없습니다.' })
  })

  it('saves and reads preferredMap on profiles', async () => {
    const { client, sent } = clientWith(({ method, body }) => {
      if (method === 'GET') return Response.json([])
      return Response.json(
        method === 'POST'
          ? { ...PROFILE, preferred_map: body?.preferred_map }
          : [{ id: 'me' }]
      )
    })
    const repo = new SupabaseUserRepository(client)
    const created = await repo.ensureProfile({ ...input, preferredMap: 'KAKAO' })
    expect(created.data?.preferredMap).toBe('KAKAO')
    expect(sent('POST')[0].body).toMatchObject({ preferred_map: 'KAKAO' })

    const updated = await repo.updatePreferredMap('me', 'NAVER')
    expect(updated).toEqual({ data: undefined, error: null })
    expect(sent('PATCH')[0].body).toMatchObject({ preferred_map: 'NAVER' })
  })

  it('strips legacy emojis from status_message and falls back to 온라인 when empty', async () => {
    const readStatus = async (status_message: string) => {
      const { client } = clientWith(() => Response.json([{ ...PROFILE, status_message }]))
      const result = await new SupabaseUserRepository(client).findById('me')
      return result.data?.statusMessage
    }
    expect(await readStatus('식사 중 🍱')).toBe('식사 중')
    expect(await readStatus('🍱')).toBe('온라인')
  })

  it('strips emojis before writing status_message and falls back to 온라인 when empty', async () => {
    const { client, sent } = clientWith(() => Response.json([{ id: 'me' }]))
    const repo = new SupabaseUserRepository(client)

    expect(await repo.updateStatus('me', '식사 중 🍱')).toEqual({ data: undefined, error: null })
    expect(await repo.updateStatus('me', '🍱')).toEqual({ data: undefined, error: null })
    expect(sent('PATCH').map((call) => call.body?.status_message)).toEqual(['식사 중', '온라인'])
  })
})

describe('schedules', () => {
  it('asks for what overlaps the range, every running series and every exception', async () => {
    const { client, calls } = clientWith(() => Response.json([]))
    await new SupabaseScheduleRepository(client).findByRange('couple', {
      start: new Date('2027-01-10T00:00:00Z'),
      end: new Date('2027-01-11T00:00:00Z'),
    })
    expect(calls[0].params.get('couple_id')).toBe('eq.couple')
    expect(calls[0].params.get('or')).toBe(
      '(recurring_schedule_id.not.is.null,and(start_datetime.lt.2027-01-12T00:00:00.000Z,' +
        'or(recurrence_rule.not.is.null,end_datetime.gte.2027-01-09T00:00:00.000Z)))'
    )
  })

  it('tells a deletion that was not allowed from one that worked', async () => {
    const remove = (rows: object[]) =>
      new SupabaseScheduleRepository(clientWith(() => Response.json(rows)).client).delete('s')
    expect(await remove([{ id: 's' }])).toEqual({ data: undefined, error: null })
    expect((await remove([])).error).toBe('본인이 만든 일정만 삭제할 수 있습니다.')
  })
})

describe('messages for failures', () => {
  it.each([
    ['our own message for people', { code: 'P0001', message: '이미 커플에 연결되어 있습니다.' }, /^이미 커플에/],
    ['a message for developers', { code: 'P0001', message: 'Cannot change record creator' }, /^요청을 처리하지/],
    ['a broken rule', { code: '23514', message: 'violates check constraint' }, /^입력한 내용/],
    ['an expired login', { code: 'PGRST303', message: 'JWT expired' }, /^로그인이 만료/],
    ['no connection', { message: 'TypeError: Network request failed' }, /^서버에 연결하지/],
    ['no connection in Safari', { message: 'TypeError: Load failed' }, /^서버에 연결하지/],
    ['anything else', { code: 'XX000', message: 'internal' }, /^요청을 처리하지/],
  ])('translates %s', (_name, failure, expected) => {
    expect(toUserMessage(failure)).toMatch(expected)
  })

  it('turns an exception into a failure too', async () => {
    const broken = () => {
      throw new Error('not configured')
    }
    expect((await query(broken, () => 1)).error).toMatch(/^요청을 처리하지/)
    expect((await change(broken, 'nothing')).error).toMatch(/^요청을 처리하지/)
  })
})

describe('couples', () => {
  const ROW = {
    id: 'couple-1',
    invite_code: 'A7X9Q2',
    partner_1_id: 'me',
    partner_2_id: null,
    connection_date: '2026-01-01',
    theme_preference: null,
    is_active: true,
    created_at: '2027-01-03T12:00:00Z',
  }

  it('finds the newest unused invite created after the cutoff', async () => {
    const since = new Date('2027-01-03T11:55:00.000Z')
    const found = clientWith(() => Response.json(ROW))
    const invite = await new SupabaseCoupleRepository(found.client).findUnusedInvite('me', since)
    expect(invite.data).toMatchObject({ id: 'couple-1', inviteCode: 'A7X9Q2', connectionDate: '2026-01-01' })
    expect(found.calls[0].params.get('partner_1_id')).toBe('eq.me')
    expect(found.calls[0].params.get('partner_2_id')).toBe('is.null')
    expect(found.calls[0].params.get('created_at')).toBe(`gte.${since.toISOString()}`)

    const empty = clientWith(() => Response.json(null))
    expect(await new SupabaseCoupleRepository(empty.client).findUnusedInvite('me', since)).toEqual({
      data: null,
      error: null,
    })
  })

  it('deletes only unused invites created by that user', async () => {
    const { client, sent } = clientWith(() => Response.json([]))
    expect(await new SupabaseCoupleRepository(client).deleteUnusedInvites('me')).toEqual({
      data: undefined,
      error: null,
    })
    expect(sent('DELETE')[0].params.get('partner_1_id')).toBe('eq.me')
    expect(sent('DELETE')[0].params.get('partner_2_id')).toBe('is.null')
  })

  it('updates connection_date and reports when no couple matches', async () => {
    const ok = clientWith(() => Response.json([{ id: 'couple-1' }]))
    expect(await new SupabaseCoupleRepository(ok.client).updateConnectionDate('couple-1', '2026-01-02')).toEqual({
      data: undefined,
      error: null,
    })
    expect(ok.sent('PATCH')[0].body).toEqual({ connection_date: '2026-01-02' })

    const missing = clientWith(() => Response.json([]))
    expect(
      (await new SupabaseCoupleRepository(missing.client).updateConnectionDate('couple-1', '2026-01-02')).error
    ).toBe('커플 정보를 찾을 수 없습니다.')
  })

  it('calls match_couple RPC with both invite code and connection date', async () => {
    const { client, sent } = clientWith(() => Response.json('couple-1'))
    expect(await new SupabaseCoupleRepository(client).matchPartner('A7X9Q2', '2026-01-02')).toEqual({
      data: 'couple-1',
      error: null,
    })
    expect(sent('POST')[0].body).toEqual({
      p_invite_code: 'A7X9Q2',
      p_connection_date: '2026-01-02',
    })
  })
})
