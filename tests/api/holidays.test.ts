import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createHolidaysHandler } from '@/infrastructure/api/handlers/holidays'
import { createRateLimiter } from '@/infrastructure/api/rateLimiter'
import { createHolidaySource } from '@/infrastructure/holidays/kasiHolidays'

const KEY = 'secret-key'
const item = (locdate: string, dateName: string, isHoliday = 'Y') =>
  `<item><dateKind>01</dateKind><dateName>${dateName}</dateName><isHoliday>${isHoliday}</isHoliday><locdate>${locdate}</locdate><seq>1</seq></item>`
const answer = (items = '', code = '00') =>
  `<?xml version="1.0"?><response><header><resultCode>${code}</resultCode></header><body><items>${items}</items></body></response>`

describe('public holidays from the institute', () => {
  let asked: string[]
  let now: number
  let logged: ReturnType<typeof vi.spyOn>[]
  const stub = (byYear: Record<string, string>, status = 200) => {
    asked = []
    vi.stubGlobal('fetch', async (input: unknown) => {
      const year = new URL(String(input)).searchParams.get('solYear') ?? ''
      asked.push(year)
      return new Response(byYear[year] ?? answer(), { status })
    })
  }
  const create = () => {
    const handler = createHolidaysHandler({
      verifyToken: async (token) => (token === 'valid-token' ? { id: 'user-1' } : null),
      rateLimiter: createRateLimiter(),
      loadHolidays: createHolidaySource(() => now),
    })
    return (token = 'valid-token') =>
      handler(
        new Request('http://localhost/api/holidays', {
          method: 'POST',
          headers: { authorization: `Bearer ${token}` },
          body: '{}',
        })
      )
  }
  const read = async (res: Response) => ((await res.json()) as { data: unknown }).data

  beforeEach(() => {
    // Already 2027 in Korea.
    now = Date.parse('2026-12-31T16:00:00Z')
    vi.stubEnv('KASI_SERVICE_KEY', KEY)
    logged = [
      vi.spyOn(console, 'warn').mockImplementation(() => {}),
      vi.spyOn(console, 'error').mockImplementation(() => {}),
    ]
  })

  it('lists the years around this one with the names people use', async () => {
    stub({
      2027: answer(
        item('20270101', '1월1일') +
          item('20270209', '대체공휴일(설날)') +
          item('20270312', '임시공휴일(대통령 선거 &amp; 투표)') +
          item('20270405', '식목일', 'N')
      ),
      2028: answer(item('20281003', '개천절') + ['02', '03', '04'].map((day) => item(`202810${day}`, '추석')).join('') + item('20270101', '다른 해')),
    })
    expect(await read(await create()())).toEqual({
      years: {
        2027: { '2027-01-01': '신정', '2027-02-09': '대체공휴일', '2027-03-12': '임시공휴일(대통령 선거 & 투표)' },
        2028: { '2028-10-02': '추석 연휴', '2028-10-03': '개천절 · 추석', '2028-10-04': '추석 연휴' },
      },
      isComplete: true,
    })
    expect(asked).toEqual(['2026', '2027', '2028', '2029'])
  })

  it('asks again only after half a day', async () => {
    stub({ 2027: answer(item('20270101', '1월1일')) })
    const call = create()
    await Promise.all([call(), call()])
    await call()
    expect(asked).toHaveLength(4)
    now += 12 * 60 * 60 * 1000
    await call()
    expect(asked).toHaveLength(8)
  })

  it('gives the years it could read, and tries only the others again after a while', async () => {
    const good = answer(item('20270101', '1월1일'))
    const years = { 2027: { '2027-01-01': '신정' } }
    stub({ 2026: answer('', '22'), 2027: good })
    const call = create()
    expect(await read(await call())).toEqual({ years, isComplete: false })
    await call()
    expect(asked).toHaveLength(4)
    now += 5 * 60 * 1000
    stub({ 2027: good })
    expect(await read(await call())).toEqual({ years, isComplete: true })
    expect(asked).toEqual(['2026'])
  })

  it('keeps giving what it read before while the institute is down', async () => {
    stub({ 2027: answer(item('20270101', '1월1일')) })
    const call = create()
    await call()
    now += 12 * 60 * 60 * 1000
    stub({}, 500)
    expect(await read(await call())).toEqual({ years: { 2027: { '2027-01-01': '신정' } }, isComplete: false })
  })

  it('fails without showing the key', async () => {
    stub({}, 500)
    const res = await create()()
    expect(res.status).toBe(503)
    vi.stubGlobal('fetch', async () => {
      throw new Error('fetch failed')
    })
    expect((await create()()).status).toBe(503)
    vi.stubEnv('KASI_SERVICE_KEY', '')
    expect((await create()()).status).toBe(503)
    expect(JSON.stringify([await res.json(), logged.map((spy) => spy.mock.calls)])).not.toContain(KEY)
  })

  it('needs a login', async () => {
    stub({})
    expect((await create()('bad')).status).toBe(401)
    expect(asked).toEqual([])
  })
})
