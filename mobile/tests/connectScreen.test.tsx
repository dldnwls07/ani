import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { useAuthStore } from '@/hooks/useAuthStore'
import { refreshSessionStores } from '@/hooks/useSessionActions'
import { coupleUseCase } from '@/infrastructure/di/usecases'
import ConnectScreen from '../src/app/connect'

jest.mock('@/infrastructure/di/usecases', () => ({
  coupleUseCase: {
    getInvite: jest.fn(),
    createInvite: jest.fn(),
    changeConnectionDate: jest.fn(),
    matchCouple: jest.fn(),
  },
}))
jest.mock('@/hooks/useSessionActions', () => ({
  refreshSessionStores: jest.fn(),
  useSignOut: () => ({ signingOut: false, error: null, signOut: jest.fn() }),
}))
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('../src/ui/DatePickerField', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    useTodayEnd: () => new Date(2027, 0, 3, 23, 59, 59, 999),
    DatePickerField: ({
      value,
      disabled,
      onChange,
    }: {
      value: string
      disabled?: boolean
      onChange: (value: string) => void
    }) => (
      <Text
        accessibilityState={{ disabled: Boolean(disabled) }}
        onPress={() => {
          if (!disabled) onChange('2026-01-02')
        }}
      >
        {`처음 만난 날 ${value}`}
      </Text>
    ),
  }
})

const NOW = new Date('2027-01-03T12:00:00Z')
const invite = (createdAt: string) =>
  ({ id: 'couple', inviteCode: 'A7X9Q2', connectionDate: '2026-01-01', createdAt }) as never
const button = (name: string) => screen.getByRole('button', { name })

beforeEach(() => {
  jest.useFakeTimers({ now: NOW })
  useAuthStore.setState({ user: { id: 'me' } as never })
  jest.mocked(coupleUseCase.getInvite).mockResolvedValue({ data: null, error: null })
  jest.mocked(coupleUseCase.createInvite).mockResolvedValue({ data: invite(NOW.toISOString()), error: null })
  jest.mocked(coupleUseCase.changeConnectionDate).mockResolvedValue({ data: undefined, error: null })
  jest.mocked(refreshSessionStores).mockResolvedValue({ status: 'authenticated', hasCouple: false })
})

afterEach(() => jest.useRealTimers())

it('makes an invite code only after the first day together is picked', async () => {
  await render(<ConnectScreen />)
  expect(button('초대 코드 만들기')).toBeDisabled()

  await fireEvent.press(screen.getByText(/처음 만난 날/))
  await fireEvent.press(button('초대 코드 만들기'))
  expect(coupleUseCase.createInvite).toHaveBeenCalledWith('me', '2026-01-02')
  expect(screen.getByText('A7X9Q2')).toBeTruthy()
  expect(screen.getByText('5:00 남음')).toBeTruthy()
})

it('brings back an unused code with the time that is left, then offers a new one', async () => {
  jest
    .mocked(coupleUseCase.getInvite)
    .mockResolvedValue({ data: invite('2027-01-03T11:56:00Z'), error: null })
  await render(<ConnectScreen />)
  expect(screen.getByText('1:00 남음')).toBeTruthy()

  await act(async () => jest.advanceTimersByTime(60_000))
  expect(screen.getByText('시간이 지났어요')).toBeTruthy()
  expect(screen.getByText('초대 코드')).toBeTruthy()
  expect(screen.queryByText('상대방에게 보내 주세요')).toBeNull()
  expect(screen.queryByRole('button', { name: '복사' })).toBeNull()

  await fireEvent.press(button('새 코드 만들기'))
  expect(coupleUseCase.createInvite).toHaveBeenCalledWith('me', '2026-01-01')
})

it('does not replace a code the partner has just used', async () => {
  jest
    .mocked(coupleUseCase.getInvite)
    .mockResolvedValue({ data: invite('2027-01-03T11:55:00Z'), error: null })
  jest.mocked(refreshSessionStores).mockResolvedValue({ status: 'authenticated', hasCouple: true })
  await render(<ConnectScreen />)
  await fireEvent.press(button('새 코드 만들기'))
  expect(refreshSessionStores).toHaveBeenCalled()
  expect(coupleUseCase.createInvite).not.toHaveBeenCalled()
})

it('corrects the first day of a code that was already made', async () => {
  jest
    .mocked(coupleUseCase.getInvite)
    .mockResolvedValue({ data: invite(NOW.toISOString()), error: null })
  await render(<ConnectScreen />)
  await fireEvent.press(screen.getByText('처음 만난 날 2026-01-01'))
  expect(coupleUseCase.changeConnectionDate).toHaveBeenCalledWith('couple', '2026-01-02')
  expect(screen.getByText('처음 만난 날 2026-01-02')).toBeTruthy()
  expect(screen.getByText('A7X9Q2')).toBeTruthy()
})

it('joins with the code and the first day, and lets a wrong day be picked again', async () => {
  jest.mocked(coupleUseCase.matchCouple).mockResolvedValue({ data: null, error: '날짜가 달라요' })
  await render(<ConnectScreen />)
  await fireEvent.press(screen.getByText('코드 입력'))
  await fireEvent.changeText(screen.getByLabelText('받은 초대 코드'), 'a7x9q2')
  expect(button('연결하기')).toBeDisabled()

  await fireEvent.press(screen.getByText(/처음 만난 날/))
  await fireEvent.press(button('연결하기'))
  expect(coupleUseCase.matchCouple).toHaveBeenCalledWith('A7X9Q2', '2026-01-02')
  expect(screen.getByText('날짜가 달라요')).toBeTruthy()
  expect(button('연결하기')).toBeEnabled()

  await fireEvent.press(screen.getByText(/처음 만난 날/))
  expect(screen.queryByText('날짜가 달라요')).toBeNull()
})

it('updates an expired invite locally without hitting the deleted DB row', async () => {
  jest
    .mocked(coupleUseCase.getInvite)
    .mockResolvedValue({ data: invite('2027-01-03T11:55:00Z'), error: null })
  await render(<ConnectScreen />)
  expect(screen.getByText('시간이 지났어요')).toBeTruthy()

  await fireEvent.press(screen.getByText('처음 만난 날 2026-01-01'))
  expect(coupleUseCase.changeConnectionDate).not.toHaveBeenCalled()
  expect(screen.getByText('처음 만난 날 2026-01-02')).toBeTruthy()

  await fireEvent.press(button('새 코드 만들기'))
  expect(coupleUseCase.createInvite).toHaveBeenCalledWith('me', '2026-01-02')
})

it('keeps the edited first day synced when switching to the join tab', async () => {
  jest
    .mocked(coupleUseCase.getInvite)
    .mockResolvedValue({ data: invite(NOW.toISOString()), error: null })
  await render(<ConnectScreen />)
  await fireEvent.press(screen.getByText('처음 만난 날 2026-01-01'))
  expect(screen.getByText('처음 만난 날 2026-01-02')).toBeTruthy()

  await fireEvent.press(screen.getByText('코드 입력'))
  expect(screen.getByText('처음 만난 날 2026-01-02')).toBeTruthy()
})

it('ignores concurrent submissions while a request is already in flight', async () => {
  let resolveCreate!: (value: { data: never; error: null }) => void
  jest.mocked(coupleUseCase.createInvite).mockImplementation(
    () =>
      new Promise((resolve) => {
        resolveCreate = resolve
      })
  )
  await render(<ConnectScreen />)
  await fireEvent.press(screen.getByText(/처음 만난 날/))
  const createBtn = button('초대 코드 만들기')
  await fireEvent.press(createBtn)
  await fireEvent.press(createBtn)
  expect(coupleUseCase.createInvite).toHaveBeenCalledTimes(1)
  expect(screen.getByText('처음 만난 날 2026-01-02').props.accessibilityState).toEqual({
    disabled: true,
  })

  await act(async () => {
    resolveCreate({ data: invite(NOW.toISOString()), error: null })
  })
})
