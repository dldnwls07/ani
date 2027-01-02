import { act, renderHook } from '@testing-library/react-native'
import type { DateCourseItem } from '@/domain/course/entities/DateCourse'
import type { CoupleTableSubscription } from '@/domain/shared/ports/IRealtimeClient'
import type { WishItem } from '@/domain/wishlist/entities/WishItem'
import { useAnniversaries } from '@/hooks/useAnniversaries'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import { useDateCourse } from '@/hooks/useDateCourse'
import { useDatePlannerStore } from '@/hooks/useDatePlannerStore'
import { useWishlist } from '@/hooks/useWishlist'
import {
  anniversaryUseCase,
  realtimeClient,
  scheduleUseCase,
  wishlistUseCase,
} from '@/infrastructure/di/usecases'

jest.mock('@/infrastructure/di/usecases', () => ({
  anniversaryUseCase: { getAnniversaries: jest.fn(), deleteAnniversary: jest.fn() },
  realtimeClient: { subscribeToCoupleTable: jest.fn() },
  scheduleUseCase: { createSchedule: jest.fn() },
  wishlistUseCase: { getWishlist: jest.fn(), toggleAgree: jest.fn() },
}))

const OFFLINE = new Error('offline')
const wish = { id: 'w', title: '카페', agreedBy: [] } as unknown as WishItem
const birthday = { id: 'a', coupleId: 'couple', title: '생일', date: '2026-01-05', isRecurring: true }

beforeEach(() => {
  useAuthStore.setState({ user: { id: 'me' } as never })
  useCoupleStore.setState({ couple: { id: 'couple' } as never })
  jest.mocked(wishlistUseCase.getWishlist).mockResolvedValue({ data: [wish], error: null })
  jest.mocked(anniversaryUseCase.getAnniversaries).mockResolvedValue({ data: [birthday], error: null })
  jest.mocked(realtimeClient.subscribeToCoupleTable).mockReturnValue(() => {})
})

describe('useWishlist', () => {
  it('offers a retry after a failed load, also when a list is already shown', async () => {
    const { result } = await renderHook(() => useWishlist())
    expect(result.current).toMatchObject({ isLoaded: true, wishlist: [wish], retry: undefined })

    jest.mocked(wishlistUseCase.getWishlist).mockRejectedValueOnce(OFFLINE)
    await act(async () => result.current.reload())
    expect(result.current.error).toContain('불러오지 못했습니다')
    expect(result.current.wishlist).toEqual([wish])

    await act(async () => result.current.retry?.())
    expect(result.current).toMatchObject({ error: null, retry: undefined })
  })

  it('lets people try again after an agreement failed', async () => {
    const { result } = await renderHook(() => useWishlist())
    const toggle = jest.mocked(wishlistUseCase.toggleAgree)
    toggle.mockRejectedValueOnce(OFFLINE).mockResolvedValueOnce({ data: ['me'], error: null })
    await act(async () => result.current.toggleAgree(wish))
    expect(result.current).toMatchObject({ agreeingId: null, retry: undefined })
    expect(result.current.error).toContain('좋아요')

    await act(async () => result.current.toggleAgree(wish))
    expect(result.current.wishlist[0].agreedBy).toEqual(['me'])
    expect(result.current.error).toBeNull()
  })

  it('reloads for a deleted row only when it shows that row', async () => {
    await renderHook(() => useWishlist())
    const calls = jest.mocked(realtimeClient.subscribeToCoupleTable).mock.calls
    const { onDelete } = calls[0][0] as CoupleTableSubscription
    await act(async () => onDelete('of somebody else'))
    expect(wishlistUseCase.getWishlist).toHaveBeenCalledTimes(1)
    await act(async () => onDelete('w'))
    expect(wishlistUseCase.getWishlist).toHaveBeenCalledTimes(2)
  })
})

describe('useAnniversaries', () => {
  it('shows a yearly date every year, and can delete again after a failure', async () => {
    const { result } = await renderHook(() => useAnniversaries())
    expect(result.current.titlesOn(new Date(2027, 0, 5))).toEqual(['생일'])

    const remove = jest.mocked(anniversaryUseCase.deleteAnniversary)
    remove.mockRejectedValueOnce(OFFLINE).mockResolvedValueOnce({ data: undefined, error: null })
    await act(async () => result.current.remove('a'))
    expect(result.current.error).toContain('삭제하지 못했습니다')

    jest.mocked(anniversaryUseCase.getAnniversaries).mockResolvedValue({ data: [], error: null })
    await act(async () => result.current.remove('a'))
    expect(result.current.error).toBeNull()
    expect(result.current.titlesOn(new Date(2027, 0, 5))).toEqual([])
  })
})

describe('useDateCourse', () => {
  const stop = (time: string, place: string): DateCourseItem => ({
    time,
    place,
    recommendation: '',
    category: 'CAFE',
  })

  it('follows the day of the planner, and saves only what is missing after a partial failure', async () => {
    const course = { theme: '', title: '산책', description: '', reason: '', area: '', items: [stop('12:00', '서울숲'), stop('14:00', '카페')] }
    useDatePlannerStore.setState({
      result: { id: { day: '2027-01-02', number: 1 }, courses: [course], swapsLeft: 3 },
      courseIndex: 0,
      targetDate: '2027-01-09',
      isSaved: false,
    })
    const create = jest.mocked(scheduleUseCase.createSchedule)
    create
      .mockResolvedValueOnce({ data: {} as never, error: null })
      .mockRejectedValueOnce(OFFLINE)
      .mockResolvedValueOnce({ data: {} as never, error: null })

    const { result } = await renderHook(() => useDateCourse())
    expect(result.current.localDate).toBe('2027-01-09')
    await act(async () => result.current.addToCalendar())
    expect(result.current).toMatchObject({ saving: false, isLocked: true })
    expect(result.current.saveError).toContain('1/2건')

    await act(async () => result.current.addToCalendar())
    expect(create.mock.calls.map(([saved]) => saved.title)).toEqual(['서울숲', '카페', '카페'])
    expect(new Date(create.mock.calls[2][0].startDatetime)).toEqual(new Date(2027, 0, 9, 14))
    expect(result.current.saveError).toBeNull()
  })
})
