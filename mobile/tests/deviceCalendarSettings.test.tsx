import { fireEvent, render, screen } from '@testing-library/react-native'
import { CALENDAR_ACCESS_DENIED } from '@/application/schedule/usecases/DeviceCalendarUseCase'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import { deviceCalendarUseCase } from '@/infrastructure/di/usecases'
import { SettingsSheet } from '../src/features/SettingsSheet'

jest.mock('@/infrastructure/di/usecases', () => ({
  deviceCalendarUseCase: { isAvailable: jest.fn(), getOptions: jest.fn(), choose: jest.fn() },
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

const useCase = jest.mocked(deviceCalendarUseCase)
const onClose = jest.fn()

beforeEach(() => {
  onClose.mockReset()
  useAuthStore.setState({ user: { id: 'me' } as never })
  useCoupleStore.setState({ couple: { id: 'couple' } as never })
  useCase.isAvailable.mockReturnValue(true)
  useCase.choose.mockResolvedValue({ data: undefined, error: null })
  useCase.getOptions.mockResolvedValue({
    data: {
      calendars: [
        { id: 'work', title: '회사' },
        { id: 'own', title: '개인' },
      ],
      importedIds: ['work'],
      isExporting: false,
    },
    error: null,
  })
})

const open = async () => {
  await render(<SettingsSheet visible onClose={onClose} />)
  await fireEvent.press(screen.getByRole('button', { name: '아이폰 달력 연결' }))
}

it('says who sees the titles, and copies only after saving', async () => {
  await open()
  expect(screen.getByText(/제목과 시간이 상대에게도 보여요/)).toBeOnTheScreen()
  expect(screen.getByRole('switch', { name: '회사' })).toBeChecked()
  await fireEvent.press(screen.getByRole('switch', { name: '회사' }))
  await fireEvent.press(screen.getByRole('switch', { name: '개인' }))
  await fireEvent.press(screen.getByRole('switch', { name: /아이폰 달력에 넣기/ }))
  expect(useCase.choose).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole('button', { name: '저장' }))
  expect(useCase.choose).toHaveBeenCalledWith(
    'me',
    'couple',
    expect.objectContaining({ importedIds: ['own'], isExporting: true })
  )
  expect(onClose).toHaveBeenCalled()
})

it('leads to the system settings when access is off', async () => {
  useCase.getOptions.mockResolvedValue({ data: null, error: CALENDAR_ACCESS_DENIED })
  await open()
  expect(screen.getByText(CALENDAR_ACCESS_DENIED)).toBeOnTheScreen()
  expect(screen.getByRole('button', { name: '설정 열기' })).toBeOnTheScreen()
  expect(screen.queryByRole('button', { name: '저장' })).toBeNull()
})

it('is not offered where the app cannot reach a phone calendar', async () => {
  useCase.isAvailable.mockReturnValue(false)
  await render(<SettingsSheet visible onClose={onClose} />)
  expect(screen.queryByText('아이폰 달력 연결')).toBeNull()
  expect(screen.getByText('로그아웃')).toBeOnTheScreen()
})
