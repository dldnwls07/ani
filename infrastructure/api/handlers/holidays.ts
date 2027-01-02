import { PlannerError } from '@/infrastructure/ai/plannerError'
import { createHandler, GuardDeps } from '@/infrastructure/api/createHandler'
import type { HolidaySource } from '@/infrastructure/holidays/kasiHolidays'

export interface HolidayDeps extends GuardDeps {
  readonly loadHolidays: HolidaySource
}

/** Public holidays by year. The same for everybody, so the body is not used. */
export const createHolidaysHandler = (deps: HolidayDeps) =>
  createHandler(deps, {
    name: 'holidays',
    rateLimit: { limit: 10, windowMs: 60_000 },
    async handle() {
      const published = await deps.loadHolidays()
      if (!published) throw new PlannerError('공휴일을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.', 503)
      return published
    },
  })
