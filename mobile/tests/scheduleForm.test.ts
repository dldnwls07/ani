import { act, renderHook } from '@testing-library/react-native'
import type { Schedule } from '@/domain/schedule/entities/Schedule'
import { createRule } from '@/domain/schedule/utils/recurrence'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import { useReminderStore } from '@/hooks/useReminderStore'
import { useScheduleForm } from '@/hooks/useScheduleForm'
import { reminderUseCase, scheduleUseCase } from '@/infrastructure/di/usecases'

jest.mock('@/infrastructure/di/usecases', () => ({
  scheduleUseCase: {
    createSchedule: jest.fn(),
    updateSchedule: jest.fn(),
    updateOccurrence: jest.fn(),
    cancelOccurrence: jest.fn(),
    deleteSchedule: jest.fn(),
    getSeries: jest.fn(),
  },
  reminderUseCase: { requestPermission: jest.fn(), setReminder: jest.fn() },
}))

const useCase = jest.mocked(scheduleUseCase)
const reminders = jest.mocked(reminderUseCase)
const schedule = (changes: Partial<Schedule> = {}): Schedule => ({
  id: 's',
  coupleId: 'couple',
  creatorId: 'me',
  title: '저녁',
  startDatetime: new Date(2027, 0, 5, 18).toISOString(),
  endDatetime: new Date(2027, 0, 5, 20).toISOString(),
  isAllDay: false,
  scheduleType: 'SHARED',
  createdAt: '2027-01-01T00:00:00Z',
  ...changes,
})
const occurrence = (changes: Partial<Schedule> = {}) =>
  schedule({ recurrenceRule: 'FREQ=WEEKLY', timeZone: 'Asia/Seoul', originalDate: '2027-01-05', ...changes })

async function setup() {
  const { result } = await renderHook(() => useScheduleForm(new Date(2027, 0, 5)))
  /** Runs one step on the form as it is now. */
  const run = (step: (form: typeof result.current) => unknown) =>
    act(async () => void (await step(result.current)))
  return { form: () => result.current, run }
}

beforeEach(() => {
  useAuthStore.setState({ user: { id: 'me' } as never })
  useCoupleStore.setState({ couple: { id: 'couple' } as never })
  useReminderStore.getState().setReminders([])
  for (const method of Object.values(useCase)) {
    jest.mocked(method as jest.Mock).mockResolvedValue({ data: schedule(), error: null })
  }
})

describe('the reminder', () => {
  beforeEach(() => {
    useReminderStore.getState().setReminders([{ scheduleId: 's', minutesBefore: 30 }])
    reminders.requestPermission.mockResolvedValue({ data: true, error: null })
    reminders.setReminder.mockReset().mockResolvedValue({ data: undefined, error: null })
  })

  it('is saved for a new schedule once that has an id', async () => {
    const { form, run } = await setup()
    await run((f) => f.openAdd())
    await run((f) => f.setTitle('저녁'))
    await run((f) => f.reminder?.choose(10))
    expect(form().reminder).toMatchObject({ minutesBefore: 10, isBlocked: false })
    await run((f) => f.save())
    expect(reminders.setReminder).toHaveBeenCalledWith('me', 's', 10)
  })

  it('shows what is saved, and saving without a change leaves it alone', async () => {
    useReminderStore.getState().reset()
    const { form, run } = await setup()
    await run((f) => f.openEdit(schedule()))
    expect(form().reminder).toBeNull()
    await run(() => useReminderStore.getState().setError('offline'))
    expect(form().reminderError).toBe('offline')
    await run(() => useReminderStore.getState().setReminders([{ scheduleId: 's', minutesBefore: 30 }]))
    expect(form().reminder?.minutesBefore).toBe(30)
    await run((f) => f.save())
    expect(reminders.setReminder).not.toHaveBeenCalled()
  })

  it('moves to what an all-day schedule offers and can be taken off', async () => {
    const { form, run } = await setup()
    await run((f) => f.openEdit(schedule()))
    await run((f) => f.times.toggleAllDay())
    expect(form().reminder?.minutesBefore).toBe(0)
    await run((f) => f.reminder?.choose(null))
    await run((f) => f.save())
    expect(reminders.setReminder).toHaveBeenCalledWith('me', 's', null)
  })

  it('belongs to the series and says when the phone blocks it', async () => {
    reminders.requestPermission.mockResolvedValue({ data: false, error: null })
    const { form, run } = await setup()
    await run((f) => f.openEdit(occurrence()))
    expect(form().reminder).toBeNull()
    await run((f) => f.chooseScope('series'))
    await run((f) => f.reminder?.choose(60))
    expect(form().reminder?.isBlocked).toBe(true)
    await run((f) => f.openEdit(schedule()))
    // Alerts may have been turned off after the reminder was saved.
    expect(form().reminder?.isBlocked).toBe(true)
  })
})

describe('what few schedules need', () => {
  it('stays folded on a new schedule until it is asked for', async () => {
    const { form, run } = await setup()
    await run((f) => f.openAdd())
    expect(form().showsMore).toBe(false)
    await run((f) => f.showMore())
    expect(form().showsMore).toBe(true)
    await run((f) => f.close())
    await run((f) => f.openAdd())
    expect(form().showsMore).toBe(false)
  })

  it.each([
    ['notes', { description: '예약 7시' }, true],
    ['privacy', { scheduleType: 'PRIVATE' as const }, true],
    ['repeating', { recurrenceRule: 'FREQ=WEEKLY' }, true],
    ['nothing', {}, false],
  ])('is open from the start when the schedule uses %s', async (_, changes, expected) => {
    const { form, run } = await setup()
    await run((f) => f.openEdit(schedule(changes)))
    expect(form().showsMore).toBe(expected)
  })
})

describe('a new schedule', () => {
  it('needs a title, then saves it for both and closes', async () => {
    const { form, run } = await setup()
    await run((f) => f.openAdd())
    expect(form().canSave).toBe(false)
    await run((f) => f.setTitle('  영화 '))
    await run((f) => f.save())
    expect(useCase.createSchedule).toHaveBeenCalledWith(
      expect.objectContaining({ title: '영화', coupleId: 'couple', creatorId: 'me', scheduleType: 'SHARED', attendee: 'BOTH' })
    )
    expect(form().isOpen).toBe(false)
  })

  it('can be private and forces the creator as attendee', async () => {
    const { form, run } = await setup()
    await run((f) => f.openAdd())
    await run((f) => f.setTitle('선물 사기'))
    await run((f) => f.togglePrivate())
    expect(form().attendee).toBe('ME')
    await run((f) => f.save())
    expect(useCase.createSchedule.mock.calls[0][0]).toMatchObject({
      scheduleType: 'PRIVATE',
      attendee: 'CREATOR',
    })
  })

  it('sets duration crossing midnight and prefills a draft without polluting location', async () => {
    const { form, run } = await setup()
    await run((f) =>
      f.openAddWithDraft(
        { title: '파스타', notes: 'https://example.com', attendee: 'BOTH' },
        new Date(2027, 0, 10)
      )
    )
    expect(form()).toMatchObject({
      isOpen: true,
      title: '파스타',
      location: '',
      notes: 'https://example.com',
      showsMore: true,
      attendee: 'BOTH',
    })
    await run((f) => f.times.setStartTime('23:00'))
    await run((f) => f.times.setDuration(120))
    expect(form().times.durationMinutes).toBe(120)
    expect(form().times.endTime).toBe('01:00')
    expect(form().times.endDate.getDate()).toBe(11)
  })

  it('is not sent while it ends before it starts or stops repeating before it begins', async () => {
    const { form, run } = await setup()
    await run((f) => f.openAdd())
    await run((f) => f.setTitle('여행'))
    await run((f) => f.times.setEndDate(new Date(2027, 0, 3)))
    await run((f) => f.save())
    expect(form().error).toContain('종료가 시작보다')

    await run((f) => f.times.setEndDate(new Date(2027, 0, 6)))
    await run((f) => f.repeat?.setRule({ ...createRule('WEEKLY'), until: '2020-01-01' }))
    await run((f) => f.save())
    expect(form().error).toContain('반복 종료일')

    await run((f) => f.repeat?.setRule({ ...createRule('WEEKLY'), until: '20270-01-01' }))
    await run((f) => f.save())
    expect(form().error).toContain('다시 확인')

    await run((f) => f.repeat?.setRule({ ...createRule('WEEKLY'), count: 0 }))
    await run((f) => f.save())
    expect(form().error).toContain('반복 횟수')
    expect(useCase.createSchedule).not.toHaveBeenCalled()
  })

  it('does not hold one day of a series to the rule of the others', async () => {
    const weekly = occurrence({ recurrenceRule: 'FREQ=WEEKLY;BYDAY=TU,TH;UNTIL=20270105' })
    useCase.getSeries.mockResolvedValue({ data: weekly, error: null })
    useCase.updateOccurrence.mockResolvedValue({ data: weekly, error: null })
    const { form, run } = await setup()
    await run((f) => f.openEdit(weekly))
    await run((f) => f.times.setStartDate(new Date(2027, 0, 6)))
    await run((f) => f.save())
    expect(form().error).toBeNull()
    const changes = useCase.updateOccurrence.mock.lastCall?.[2]
    expect(new Date(changes?.startDatetime ?? '').getDate()).toBe(6)
  })

  it('begins on the first of the weekdays it repeats on', async () => {
    const { form, run } = await setup()
    await run((f) => f.openAdd())
    await run((f) => f.setTitle('운동'))
    // A Tuesday.
    await run((f) => f.times.setStartDate(new Date(2027, 0, 5)))
    await run((f) => f.repeat?.setRule({ ...createRule('WEEKLY'), weekdays: [1, 5], count: 4 }))
    await run((f) => f.save())
    expect(form().error).toBeNull()
    const [saved] = useCase.createSchedule.mock.lastCall ?? []
    expect(saved?.recurrenceRule).toBe('FREQ=WEEKLY;BYDAY=MO,FR;COUNT=4')
    expect(new Date(saved?.startDatetime ?? '').getDate()).toBe(8)
  })

  it('stays open with the reason when saving fails, even by an exception', async () => {
    const { form, run } = await setup()
    await run((f) => f.openAdd())
    await run((f) => f.setTitle('영화'))
    useCase.createSchedule.mockRejectedValue(new Error('offline'))
    await run((f) => f.save())
    expect(form()).toMatchObject({ isOpen: true, title: '영화', pending: null, canSave: true })
    expect(form().error).toContain('일정 등록에 실패했습니다')
  })
})

describe('an existing schedule', () => {
  it('cannot be hidden again once shared, or deleted by the partner', async () => {
    const { form, run } = await setup()
    await run((f) => f.openEdit(schedule({ creatorId: 'partner' })))
    expect(form()).toMatchObject({ canChangePrivacy: false, canDelete: false })
    await run((f) => f.save())
    expect(useCase.updateSchedule.mock.calls[0][1]).not.toHaveProperty('scheduleType')
  })

  it('stays HIDDEN when something else changes', async () => {
    const { run } = await setup()
    await run((f) => f.openEdit(schedule({ scheduleType: 'HIDDEN' })))
    await run((f) => f.setNotes('메모'))
    await run((f) => f.save())
    expect(useCase.updateSchedule).toHaveBeenCalledWith(
      's',
      expect.objectContaining({ description: '메모', scheduleType: 'HIDDEN' })
    )
  })
})

describe('one day of a repeating schedule', () => {
  it('changes only that day by default, and the whole series when asked', async () => {
    const series = occurrence({ title: '운동', originalDate: undefined })
    useCase.getSeries.mockResolvedValue({ data: series, error: null })
    const { form, run } = await setup()
    await run((f) => f.openEdit(occurrence()))
    expect(form().repeat).toBeNull()
    await run((f) => f.save())
    expect(useCase.updateOccurrence).toHaveBeenCalledTimes(1)
    expect(useCase.updateOccurrence.mock.calls[0][2]).not.toHaveProperty('recurrenceRule')

    await run((f) => f.openEdit(occurrence()))
    await run((f) => f.chooseScope('series'))
    expect(form().title).toBe('운동')
    await run((f) => f.save())
    expect(useCase.updateSchedule).toHaveBeenCalledWith(
      's',
      expect.objectContaining({ recurrenceRule: 'FREQ=WEEKLY' })
    )
  })

  it('ignores a series that arrives after another schedule was opened', async () => {
    let finish: (loaded: { data: Schedule; error: null }) => void = () => {}
    useCase.getSeries.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))
    const { form, run } = await setup()
    await run((f) => f.openEdit(occurrence()))
    await run((f) => f.openEdit(schedule({ id: 'other' })))
    await run(() => finish({ data: occurrence(), error: null }))
    expect(form()).toMatchObject({ canEditSeries: false, canChooseScope: false })
  })

  it('says why the series could not be loaded', async () => {
    useCase.getSeries.mockRejectedValue(new Error('offline'))
    const { form, run } = await setup()
    await run((f) => f.openEdit(occurrence()))
    expect(form().error).toMatch(/^반복 일정을 불러오지 못했습니다: (?!null)/)
    expect(form().canDelete).toBe(false)
  })
})
