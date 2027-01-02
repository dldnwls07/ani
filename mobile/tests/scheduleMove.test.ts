import { act, renderHook } from '@testing-library/react-native'
import type { Schedule } from '@/domain/schedule/entities/Schedule'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useScheduleMove } from '@/hooks/useScheduleMove'
import { useToast } from '@/hooks/useToast'
import { scheduleUseCase } from '@/infrastructure/di/usecases'

jest.mock('@/infrastructure/di/usecases', () => ({
  scheduleUseCase: { updateSchedule: jest.fn(), updateOccurrence: jest.fn() },
}))

const useCase = jest.mocked(scheduleUseCase)
const at = (hours: number, minutes = 0) => new Date(2027, 0, 5, hours, minutes).toISOString()
const dinner: Schedule = {
  id: 's',
  coupleId: 'couple',
  creatorId: 'me',
  title: '저녁',
  startDatetime: at(18),
  endDatetime: at(20),
  isAllDay: false,
  scheduleType: 'SHARED',
  createdAt: '',
  updatedAt: '',
}
const moved = { startDatetime: at(19, 15), endDatetime: at(21, 15) }

/** Answers the save when the test says so. */
function holdSave() {
  let answer = (_error: string | null) => {}
  useCase.updateSchedule.mockReturnValue(
    new Promise((resolve) => {
      answer = (error) =>
        resolve(error === null ? { data: dinner, error } : { data: null, error })
    })
  )
  return (error: string | null) => act(async () => answer(error))
}

const setup = (list: readonly Schedule[] = [dinner]) =>
  renderHook(({ schedules }) => useScheduleMove(schedules), { initialProps: { schedules: list } })

beforeEach(() => useAuthStore.setState({ user: { id: 'me' } as never }))

it('shows the new time at once and until the list is loaded again', async () => {
  const answer = holdSave()
  const { result, rerender } = await setup()
  await act(async () => result.current.move?.(dinner, 19 * 60 + 15))

  expect(useCase.updateSchedule).toHaveBeenCalledWith('s', expect.objectContaining({ ...moved, isAllDay: false }))
  expect(result.current.schedules[0]).toMatchObject(moved)
  expect(result.current.move).toBeUndefined()

  await answer(null)
  expect(result.current.schedules[0]).toMatchObject(moved)
  // A day of a series would be created a second time from the old list.
  expect(result.current.move).toBeUndefined()
  expect(result.current.isMoving(dinner)).toBe(true)

  const reloaded = [{ ...dinner, startDatetime: at(8) }]
  await rerender({ schedules: reloaded })
  expect(result.current.schedules).toBe(reloaded)
  expect(result.current.move).toBeDefined()
  expect(result.current.isMoving(dinner)).toBe(false)
})

it('goes back and says why when the move was not saved', async () => {
  const answer = holdSave()
  const { result } = await setup()
  await act(async () => result.current.move?.(dinner, 19 * 60 + 15))
  await answer('연결이 끊겼습니다.')

  expect(result.current.schedules).toEqual([dinner])
  expect(useToast.getState().toast?.message).toContain('연결이 끊겼습니다.')
})

it('moves one day of a series only', async () => {
  const weekly = { ...dinner, recurrenceRule: 'FREQ=WEEKLY', originalDate: '2027-01-05' }
  useCase.updateOccurrence.mockResolvedValue({ data: weekly, error: null })
  const { result } = await setup([weekly])
  await act(async () => result.current.move?.(weekly, 19 * 60 + 15))

  expect(useCase.updateOccurrence).toHaveBeenCalledWith(weekly, 'me', expect.objectContaining(moved))
  expect(useCase.updateSchedule).not.toHaveBeenCalled()
})
