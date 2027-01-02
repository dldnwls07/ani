import { fireEvent, render, screen } from '@testing-library/react-native'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import { useScheduleDraftStore } from '@/hooks/useScheduleDraftStore'
import { clearSessionStores } from '@/hooks/useSessionActions'
import { wishlistUseCase } from '@/infrastructure/di/usecases'
import WishlistScreen from '../src/app/(tabs)/wishlist'

const mockNavigate = jest.fn()

jest.mock('expo-router', () => ({
  useFocusEffect: jest.fn(),
  useRouter: () => ({ navigate: mockNavigate }),
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('@/infrastructure/di/usecases', () => ({
  authUseCase: {},
  deviceCalendarUseCase: { clear: jest.fn().mockResolvedValue({ data: undefined, error: null }) },
  realtimeClient: { subscribeToCoupleTable: jest.fn(() => () => {}) },
  reminderUseCase: { clear: jest.fn().mockResolvedValue({ data: undefined, error: null }) },
  scheduleCacheUseCase: { clear: jest.fn().mockResolvedValue(undefined) },
  wishlistUseCase: { getWishlist: jest.fn(), toggleAgree: jest.fn() },
}))

it('hands a one-shot title and sanitized URL draft to the calendar tab without polluting location', async () => {
  useAuthStore.setState({ user: { id: 'me', nickname: '민지' } as never })
  useCoupleStore.setState({
    couple: { id: 'couple' } as never,
    partner: { id: 'partner', nickname: '지훈' } as never,
  })
  useScheduleDraftStore.getState().clear()
  jest.mocked(wishlistUseCase.getWishlist).mockResolvedValue({
    data: [
      {
        id: 'w1',
        coupleId: 'couple',
        creatorId: 'me',
        title: '비 오는 날 파스타',
        linkUrl: 'https://example.com/pasta',
        category: 'RESTAURANT',
        agreedBy: ['me', 'partner'],
        createdAt: '2027-01-01T00:00:00.000Z',
      },
      {
        id: 'w2',
        coupleId: 'couple',
        creatorId: 'me',
        title: '위험 링크 장소',
        linkUrl: 'javascript:alert(1)',
        category: 'CAFE',
        agreedBy: [],
        createdAt: '2027-01-01T00:00:00.000Z',
      },
    ],
    error: null,
  })

  await render(<WishlistScreen />)
  const buttons = await screen.findAllByRole('button', { name: '일정 잡기' })
  await fireEvent.press(buttons[0])

  expect(mockNavigate).toHaveBeenCalledWith('/')
  expect(useScheduleDraftStore.getState().consumeDraft()).toEqual({
    title: '비 오는 날 파스타',
    notes: 'https://example.com/pasta',
    attendee: 'BOTH',
  })
  expect(useScheduleDraftStore.getState().consumeDraft()).toBeNull()

  await fireEvent.press(buttons[1])
  expect(useScheduleDraftStore.getState().draft).toEqual({
    title: '위험 링크 장소',
    notes: '',
    attendee: 'BOTH',
  })

  clearSessionStores()
  expect(useScheduleDraftStore.getState().draft).toBeNull()
})
