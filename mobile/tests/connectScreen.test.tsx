import { fireEvent, render, screen } from '@testing-library/react-native'
import { useAuthStore } from '@/hooks/useAuthStore'
import { coupleUseCase } from '@/infrastructure/di/usecases'
import ConnectScreen from '../src/app/connect'

jest.mock('@/infrastructure/di/usecases', () => ({ coupleUseCase: { createCouple: jest.fn() } }))
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('../src/ui/DatePickerField', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    DatePickerField: ({ label, onChange }: { label: string; onChange: (value: string) => void }) => (
      <Text onPress={() => onChange('2026-01-01')}>{label}</Text>
    ),
  }
})

it('makes an invite code only after the first day together is picked', async () => {
  useAuthStore.setState({ user: { id: 'me' } as never })
  jest
    .mocked(coupleUseCase.createCouple)
    .mockResolvedValue({ data: { coupleId: 'couple', inviteCode: 'A7X9Q2' }, error: null })
  await render(<ConnectScreen />)
  const create = () => screen.getByRole('button', { name: '초대 코드 만들기' })

  expect(create()).toBeDisabled()
  await fireEvent.press(create())
  expect(coupleUseCase.createCouple).not.toHaveBeenCalled()

  await fireEvent.press(screen.getByText('처음 만난 날'))
  await fireEvent.press(create())
  expect(coupleUseCase.createCouple).toHaveBeenCalledWith('me', '2026-01-01')
  expect(await screen.findByText('A7X9Q2')).toBeTruthy()
})
