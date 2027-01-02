import { fireEvent, render, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import type { Schedule } from '@/domain/schedule/entities/Schedule'
import { getColorTone } from '@/domain/schedule/utils/scheduleColor'
import { toMonthItems } from '@/hooks/monthLayout'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import { deviceCalendarUseCase } from '@/infrastructure/di/usecases'
import { AgendaDay } from '../src/features/AgendaDay'
import { ColorFields } from '../src/features/ColorFields'
import { ColorPicker } from '../src/features/ColorPicker'
import { DeviceCalendarSettings } from '../src/features/DeviceCalendarSettings'
import { MonthBars } from '../src/features/MonthBars'
import { TimetableBlockView } from '../src/features/TimetableBlockView'

jest.mock('@/infrastructure/di/usecases', () => ({
  deviceCalendarUseCase: {
    isAvailable: jest.fn(() => true),
    getOptions: jest.fn(),
    choose: jest.fn(),
  },
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

const getOptions = jest.mocked(deviceCalendarUseCase.getOptions)
const choose = jest.mocked(deviceCalendarUseCase.choose)

const day = new Date(2027, 0, 5)
const customSchedule: Schedule = {
  id: 'ext-1',
  coupleId: 'couple',
  creatorId: 'me',
  title: '팀 미팅',
  startDatetime: new Date(2027, 0, 5, 10).toISOString(),
  endDatetime: new Date(2027, 0, 5, 11).toISOString(),
  isAllDay: false,
  scheduleType: 'SHARED',
  attendee: 'CREATOR',
  color: '#34C759',
  isExternal: true,
  createdAt: '2027-01-01T00:00:00Z',
}

describe('custom schedule and Apple Calendar colors', () => {
  it('fills month bars with the custom color tone', async () => {
    const tone = getColorTone('#34C759')
    const week = Array.from({ length: 7 }, (_, i) => new Date(2027, 0, 3 + i))
    const items = toMonthItems([customSchedule], week, () => [], 'me')

    await render(<MonthBars week={week} items={items} />)
    const monthTitle = screen.getByText('팀 미팅', { includeHiddenElements: true })
    expect(StyleSheet.flatten(monthTitle.props.style).color).toBe(tone.text)
    expect(StyleSheet.flatten(monthTitle.parent?.props.style).backgroundColor).toBe(tone.tint)
  })

  it('fills timetable blocks with the custom color tone and ribbon', async () => {
    const tone = getColorTone('#34C759')
    await render(
      <TimetableBlockView
        block={{
          schedule: customSchedule,
          minutes: { start: 600, end: 660 },
          left: 0,
          width: 1,
        }}
        day={day}
        userId="me"
        showsTime
        onPress={jest.fn()}
        onDragChange={jest.fn()}
      />
    )
    const blockButton = screen.getByRole('button', { name: /팀 미팅/ })
    expect(StyleSheet.flatten(blockButton.props.style)).toMatchObject({
      backgroundColor: tone.tint,
      borderLeftColor: tone.dot,
    })
  })

  it('keeps owner text readable in agenda rows with custom colors', async () => {
    await render(
      <AgendaDay
        day={day}
        schedules={[customSchedule]}
        anniversaries={[]}
        userId="me"
        onEdit={jest.fn()}
        onDeleteAnniversary={jest.fn()}
      />
    )
    expect(screen.getByText('나')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: /#34C759 색상/ })).toBeOnTheScreen()
  })

  it('lets users pick any custom hex color in ColorFields and reset it', async () => {
    const toggleColor = jest.fn()
    const setColor = jest.fn()
    await render(
      <ColorFields
        form={{
          title: '운동',
          color: '#34C759',
          toggleColor,
          setColor,
        }}
      />
    )

    await fireEvent.press(screen.getByRole('button', { name: '직접 색상 고르기' }))
    expect(screen.getByText('운동')).toBeOnTheScreen()

    await fireEvent.changeText(screen.getByLabelText('색상 코드'), '#0F766E')
    expect(setColor).toHaveBeenCalledWith('#0F766E')

    await fireEvent.press(screen.getByRole('button', { name: '기본 색' }))
    expect(setColor).toHaveBeenCalledWith(null)
  })

  it('fits six custom color swatches in a row', async () => {
    await render(<ColorPicker value={null} previewLabel="일정" onChange={jest.fn()} />)

    const cell = StyleSheet.flatten(screen.getByRole('button', { name: '#C24141 색상' }).props.style)
    const width = parseFloat(cell.width)
    expect(Math.floor(100 / width)).toBe(6)
  })

  it('shows Apple Calendar colors in DeviceCalendarSettings and saves per-calendar overrides', async () => {
    useAuthStore.setState({ user: { id: 'me' } as never })
    useCoupleStore.setState({ couple: { id: 'couple' } as never })
    getOptions.mockResolvedValue({
      data: {
        calendars: [
          { id: 'work', title: '업무', color: '#007AFF' },
          { id: 'personal', title: '개인', color: '#34C759' },
        ],
        importedIds: ['work'],
        isExporting: false,
        calendarColors: {},
      },
      error: null,
    })
    choose.mockResolvedValue({ data: undefined, error: null })
    const onSaved = jest.fn()

    await render(<DeviceCalendarSettings onSaved={onSaved} />)
    await screen.findByText('업무')

    await fireEvent.press(screen.getByRole('button', { name: '업무 색상 바꾸기' }))
    await fireEvent.changeText(screen.getByLabelText('색상 코드'), '#7C3AED')
    expect(screen.getByText('애플 달력 색')).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('button', { name: '저장' }))
    expect(choose).toHaveBeenCalledWith(
      'me',
      'couple',
      expect.objectContaining({
        importedIds: ['work'],
        calendarColors: { work: '#7C3AED' },
      })
    )
    expect(onSaved).toHaveBeenCalled()
  })
})
