import { create } from 'zustand'
import { getHolidayName, HolidayYears } from '@/domain/shared/holidays'
import { holidayUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'

/** What the server published. Empty until then, when the list inside the app is used. */
export const useHolidayStore = create<{ published: HolidayYears }>(() => ({ published: {} }))

/** Says nothing about a failure: the calendar still has a list, and the next time tries again. */
export async function refreshHolidays(): Promise<void> {
  const { data } = await attempt(async () => {
    useHolidayStore.setState({ published: await holidayUseCase.getSaved() })
    return holidayUseCase.refresh()
  }, '공휴일을 불러오지 못했습니다.')
  if (data) useHolidayStore.setState({ published: data })
}

export const useHolidayName = (day: Date): string | undefined =>
  useHolidayStore(({ published }) => getHolidayName(day, published))
