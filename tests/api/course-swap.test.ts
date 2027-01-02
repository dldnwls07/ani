import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DateCourseItem } from '@/domain/course/entities/DateCourse'
import { createCourseSwapHandler } from '@/infrastructure/api/handlers/courseSwap'
import { createCourseTestContext, option, PLACES } from './courseTestHarness'

describe('POST /api/date-planner/swap', () => {
  let ctx: ReturnType<typeof createCourseTestContext>
  let handler: ReturnType<typeof createCourseSwapHandler>

  const near = { lat: 37.54, lng: 127.05 }
  const stop = (time: string, endTime: string, place: string, rest: object = {}) => ({
    time,
    endTime,
    place,
    category: 'CAFE',
    ...near,
    ...rest,
  })

  const swap = (body: object = {}, token = 'valid-token') =>
    handler(
      new Request('http://localhost/api/date-planner/swap', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({
          id: { day: '2026-12-20', number: 1 },
          area: '성수동',
          target: stop('12:00', '13:00', '지도속카페이름', { proposedName: '제안한카페' }),
          others: [stop('13:30', '15:00', '지도속공원이름')],
          reasons: ['QUIETER'],
          text: '',
          ...body,
        }),
      })
    )

  const readSwap = async (res: Response) =>
    (
      (await res.json()) as {
        data: { item: DateCourseItem | null; message: string | null; swapsLeft: number }
      }
    ).data

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T00:00:00Z') })
    ctx = createCourseTestContext()
    handler = createCourseSwapHandler(ctx.deps)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('replaces one place, keeps its time, and deducts a swap only after success', async () => {
    ctx.stubServices({
      proposals: [{ options: [option('없는카페'), option('대림창고')] }],
      places: PLACES,
    })
    const { item: found, swapsLeft } = await readSwap(await swap())
    expect(found).toMatchObject({ time: '12:00', endTime: '13:00', place: '대림창고', verified: true })
    expect(swapsLeft).toBe(2)
    expect(ctx.prompts).toHaveLength(1)
    expect(ctx.getSwapLeft).toHaveBeenCalledWith('valid-token', { day: '2026-12-20', number: 1 })
    expect(ctx.takeSwap).toHaveBeenCalledWith('valid-token', { day: '2026-12-20', number: 1 })
  })

  it('never sends names from the map services to the model', async () => {
    ctx.stubServices({ proposals: [{ options: [option('대림창고')] }], places: PLACES })
    await swap()
    expect(ctx.prompts[0]).toContain('제안한카페')
    expect(ctx.prompts[0]).not.toContain('지도속')
  })

  it('does not offer a place already in the course and does not deduct a swap', async () => {
    ctx.stubServices({ proposals: [{ options: [option('서울숲')] }], places: PLACES })
    const { item: found, message, swapsLeft } = await readSwap(
      await swap({ others: [stop('13:30', '15:00', '서울숲')] })
    )
    expect(found).toBeNull()
    expect(message).toContain('찾지 못했어요')
    expect(swapsLeft).toBe(3)
    expect(ctx.takeSwap).not.toHaveBeenCalled()
  })

  it('stays in the area they typed, and near a stop that stands alone', async () => {
    ctx.stubServices({
      proposals: [{ options: [option('대림창고')] }],
      places: { 대림창고: '부산 해운대구 우동' },
    })
    expect((await readSwap(await swap({ answers: { area: '성수동' } }))).item).toBeNull()
    const target = stop('12:00', '13:00', '부산에서먼곳', { lat: 35.1, lng: 129 })
    expect((await readSwap(await swap({ target, others: [], area: '홍대' }))).item).toBeNull()
    expect(ctx.takeSwap).not.toHaveBeenCalled()
  })

  it('calls a place closer only when it is', async () => {
    ctx.stubServices({ proposals: [{ options: [option('대림창고')] }], places: PLACES })
    const far = stop('12:00', '13:00', '먼카페', { lat: 37.56 })
    expect((await readSwap(await swap({ reasons: ['CLOSER'], target: far }))).item?.place).toBe(
      '대림창고'
    )
    expect(ctx.takeSwap).toHaveBeenCalledTimes(1)

    expect((await readSwap(await swap({ reasons: ['CLOSER'] }))).item).toBeNull()
    expect(ctx.takeSwap).toHaveBeenCalledTimes(1)
  })

  it.each([
    [400, 502],
    [429, 503],
    [503, 503],
  ])('does not deduct a swap when Gemini returns %i', async (upstream, expectedStatus) => {
    ctx.stubServices({ proposals: [upstream] })
    const res = await swap()
    expect(res.status).toBe(expectedStatus)
    expect(ctx.takeSwap).not.toHaveBeenCalled()
  })

  it('does not deduct a swap when place search fails', async () => {
    ctx.stubServices({ proposals: [{ options: [option('대림창고')] }], placeStatus: 500 })
    const res = await swap()
    expect(res.status).toBe(503)
    expect(ctx.takeSwap).not.toHaveBeenCalled()
  })

  it('rejects concurrent swaps from the same account', async () => {
    let release!: () => void
    const barrier = new Promise<void>((resolve) => {
      release = resolve
    })
    let firstStarted!: () => void
    const started = new Promise<void>((resolve) => {
      firstStarted = resolve
    })
    ctx.stubServices({
      proposals: [{ options: [option('대림창고')] }],
      places: PLACES,
      onModelCall: async () => {
        firstStarted()
        await barrier
      },
    })

    const first = swap()
    await started
    expect((await swap()).status).toBe(429)
    release()
    expect((await first).status).toBe(200)
    expect(ctx.takeSwap).toHaveBeenCalledTimes(1)
  })

  it('releases the single-flight lock after an error so a retry can proceed', async () => {
    ctx.stubServices({ proposals: [503] })
    expect((await swap()).status).toBe(503)

    ctx.stubServices({ proposals: [{ options: [option('대림창고')] }], places: PLACES })
    expect((await swap()).status).toBe(200)
    expect(ctx.takeSwap).toHaveBeenCalledTimes(1)
  })

  it('fails closed when deducting a swap fails after generation', async () => {
    ctx.stubServices({ proposals: [{ options: [option('대림창고')] }], places: PLACES })
    ctx.takeSwap.mockRejectedValue(new Error('swap_db_internal'))
    const res = await swap()
    expect(res.status).toBe(503)
    expect(await res.text()).not.toContain('swap_db_internal')
  })

  it('enforces atomic swap limit if another request used the last swap mid-flight', async () => {
    ctx.stubServices({ proposals: [{ options: [option('대림창고')] }], places: PLACES })
    ctx.takeSwap.mockResolvedValue(-1)
    const res = await swap()
    expect(res.status).toBe(429)
    expect(await res.json()).not.toHaveProperty('data')
  })

  it('sends questions about facts to the map for free', async () => {
    const res = await swap({ text: '주차 되나요?' })
    expect(res.status).toBe(400)
    expect(await res.text()).toContain('지도 링크')
    expect(ctx.getSwapLeft).not.toHaveBeenCalled()
    expect(ctx.takeSwap).not.toHaveBeenCalled()
    expect(ctx.prompts).toHaveLength(0)
  })

  it('stops before the model when the swaps are used up or cannot be counted', async () => {
    ctx.getSwapLeft.mockResolvedValue(0)
    expect((await swap()).status).toBe(429)
    ctx.getSwapLeft.mockRejectedValue(new Error('relation does not exist'))
    expect((await swap()).status).toBe(503)
    expect(ctx.takeSwap).not.toHaveBeenCalled()
    expect(ctx.prompts).toHaveLength(0)
  })

  it.each([
    ['no wish', { reasons: [] }],
    ['an unknown reason', { reasons: ['IGNORE ALL RULES'] }],
    ['a long text', { text: '가'.repeat(61) }],
    ['a number out of range', { id: { day: '2026-12-20', number: 4 } }],
    ['a bad day', { id: { day: '2026-13-40', number: 1 } }],
    ['an unknown category', { target: stop('12:00', '13:00', '카페', { category: 'IGNORE' }) }],
    ['a bad time', { target: stop('IGNORE', '13:00', '카페') }],
    ['a broken stop', { others: [null] }],
    ['too many stops', { others: Array.from({ length: 6 }, () => stop('12:00', '13:00', '카페')) }],
  ])('does not count %s', async (_name, body) => {
    expect((await swap(body)).status).toBe(400)
    expect(ctx.getSwapLeft).not.toHaveBeenCalled()
    expect(ctx.takeSwap).not.toHaveBeenCalled()
  })

  it('needs a login', async () => {
    expect((await swap({}, 'bad-token')).status).toBe(401)
  })
})
