import { render, screen } from '@testing-library/react-native'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import UsScreen from '../src/app/(tabs)/us'

jest.mock('@/infrastructure/di/usecases', () => ({
  realtimeClient: { subscribeToCoupleTable: () => () => {} },
  deviceCalendarUseCase: {
    isAvailable: () => false,
    getEvents: async () => ({ data: [], error: null }),
  },
  scheduleUseCase: { getSchedules: async () => ({ data: [], error: null }) },
}))
jest.mock('expo-router', () => ({
  Link: 'Link',
  useFocusEffect: jest.fn(),
  useRouter: () => ({ navigate: jest.fn() }),
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

async function open(connectionDate: string, statusUpdatedAt: string) {
  useAuthStore.setState({ user: { id: 'me', nickname: '지니' } as never })
  useCoupleStore.setState({
    couple: { id: 'couple', connectionDate } as never,
    partner: { id: 'you', nickname: '알렉스', statusMessage: '카페', statusUpdatedAt } as never,
  })
  await render(<UsScreen />)
}

it('shows the day count and when the partner changed their status', async () => {
  await open('2026-01-01', new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString())
  expect(screen.getByText(/2026년 1월 1일부터/)).toBeOnTheScreen()
  expect(screen.getByText(/2시간 전/)).toBeOnTheScreen()
})

it('leaves out dates it cannot read instead of crashing', async () => {
  await open('2026-02-30', 'yesterday')
  expect(screen.getByText('만난 날이 아직 등록되지 않았어요')).toBeOnTheScreen()
  expect(screen.getByText('지니 · 알렉스')).toBeOnTheScreen()
  expect(screen.queryByText(/Invalid| 전$/)).toBeNull()
})
