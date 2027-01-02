import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { useAuthStore } from '@/hooks/useAuthStore'
import type { User } from '@/domain/user/entities/User'
import { chatUseCase } from '@/infrastructure/di/usecases'
import AiScreen from '../src/app/(tabs)/ai'

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('@/infrastructure/di/usecases', () => ({ chatUseCase: { getAIResponse: jest.fn() } }))

const PROMPT = '비 오는 날 뭐 하면 좋을까?'

beforeEach(async () => {
  await act(async () => useAuthStore.getState().setUser({ id: 'me' } as User))
})

it.each([
  ['the answer', { data: '전시를 보러 가요', error: null }, '전시를 보러 가요'],
  ['the reason of a failure', { data: null, error: '잠시 후 다시 시도해 주세요' }, '잠시 후 다시 시도해 주세요'],
])('sends a suggested question and shows %s', async (_name, response, shown) => {
  jest.mocked(chatUseCase.getAIResponse).mockResolvedValue(response)
  await render(<AiScreen />)
  await fireEvent.press(screen.getByRole('button', { name: PROMPT }))

  expect(chatUseCase.getAIResponse).toHaveBeenCalledWith(PROMPT)
  // Once as the suggestion, once as the sent message.
  expect(screen.getAllByText(PROMPT)).toHaveLength(2)
  expect(await screen.findByText(shown)).toBeTruthy()
})
