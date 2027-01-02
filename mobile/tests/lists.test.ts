import { act, renderHook } from '@testing-library/react-native'
import type { Anniversary } from '@/domain/couple/entities/Anniversary'
import type { DateCourseItem } from '@/domain/course/entities/DateCourse'
import type { CoupleTableSubscription } from '@/domain/shared/ports/IRealtimeClient'
import type { Result } from '@/domain/shared/types'
import type { WishItem } from '@/domain/wishlist/entities/WishItem'
import { useAnniversaries } from '@/hooks/useAnniversaries'
import { useAnniversaryForm } from '@/hooks/useAnniversaryForm'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import { useDateCourse } from '@/hooks/useDateCourse'
import { useDatePlannerStore } from '@/hooks/useDatePlannerStore'
import { useSignInAgain } from '@/hooks/useSessionActions'
import { useToast } from '@/hooks/useToast'
import { useWishForm } from '@/hooks/useWishForm'
import { useWishlist } from '@/hooks/useWishlist'
import {
  anniversaryUseCase,
  authUseCase,
  realtimeClient,
  scheduleUseCase,
  wishlistUseCase,
} from '@/infrastructure/di/usecases'

jest.mock('@/infrastructure/di/usecases', () => ({
  anniversaryUseCase: { addAnniversary: jest.fn(), getAnniversaries: jest.fn(), deleteAnniversary: jest.fn() },
  authUseCase: { forgetSession: jest.fn() },
  realtimeClient: { subscribeToCoupleTable: jest.fn() },
  scheduleUseCase: { createSchedule: jest.fn() },
  wishlistUseCase: { createWish: jest.fn(), getWishlist: jest.fn(), toggleAgree: jest.fn() },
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

describe('entry forms', () => {
  /** A request that ends when the test says so. */
  function deferred<T>() {
    let finish!: (value: T) => void
    const promise = new Promise<T>((resolve) => (finish = resolve))
    return { promise, finish }
  }
  const callbacks = () => ({ onSaved: jest.fn(), onDone: jest.fn() })
  const toast = () => useToast.getState().toast?.message

  it('leaves the next wish alone when an earlier one is saved late', async () => {
    const request = deferred<Result<WishItem>>()
    jest.mocked(wishlistUseCase.createWish).mockReturnValue(request.promise)
    const on = callbacks()
    const { result } = await renderHook(() => useWishForm(on))
    await act(async () => result.current.setTitle('A'))
    await act(async () => void result.current.save())
    await act(async () => result.current.leave())
    await act(async () => result.current.setTitle('B'))
    expect(result.current.canSave).toBe(false)

    await act(async () => request.finish({ data: wish, error: null }))
    expect(on.onSaved).toHaveBeenCalledWith(wish)
    expect(on.onDone).not.toHaveBeenCalled()
    expect(result.current).toMatchObject({ title: 'B', canSave: true })
  })

  it('reports an anniversary that failed after the sheet was closed, and never saves it twice', async () => {
    const request = deferred<Result<Anniversary>>()
    const add = jest.mocked(anniversaryUseCase.addAnniversary).mockReturnValue(request.promise)
    const on = callbacks()
    const { result } = await renderHook(() => useAnniversaryForm({ initialDay: new Date(2027, 0, 5), ...on }))
    await act(async () => result.current.setTitle('생일'))
    await act(async () => void result.current.save())
    await act(async () => result.current.reset())
    await act(async () => result.current.setTitle('생일'))
    await act(async () => void result.current.save())
    expect(add).toHaveBeenCalledTimes(1)
    expect(add.mock.calls[0][0].date).toBe('2027-01-05')

    await act(async () => request.finish({ data: null, error: 'offline' }))
    expect(toast()).toBe('기념일을 저장하지 못했습니다')
    expect(result.current).toMatchObject({ error: null, title: '생일', canSave: true })
    expect(on.onSaved).not.toHaveBeenCalled()
  })
})

describe('useSignInAgain', () => {
  it('opens the sign-in only once the old session is off the device', async () => {
    const forget = jest.mocked(authUseCase.forgetSession)
    forget
      .mockResolvedValueOnce({ data: null, error: 'storage' })
      .mockResolvedValueOnce({ data: undefined, error: null })
    useAuthStore.setState({ user: null, isAuthenticated: false, isInitialized: true, sessionError: '읽지 못함' })
    const { result } = await renderHook(() => useSignInAgain())
    await act(async () => result.current.signInAgain())
    expect(result.current).toMatchObject({ error: 'storage', leaving: false })
    expect(useAuthStore.getState().sessionError).toBe('읽지 못함')

    await act(async () => result.current.signInAgain())
    expect(result.current.error).toBeNull()
    expect(useAuthStore.getState()).toMatchObject({ sessionError: null, isInitialized: true, isAuthenticated: false })
  })
})

describe('useAnniversaries', () => {
  it('shows a yearly date every year, and can delete again after a failure', async () => {
    const { result } = await renderHook(() => useAnniversaries())
    expect(result.current.titlesOn(new Date(2027, 0, 5))).toEqual(['생일'])

    const remove = jest.mocked(anniversaryUseCase.deleteAnniversary)
    remove.mockRejectedValueOnce(OFFLINE).mockResolvedValueOnce({ data: undefined, error: null })
    await act(async () => result.current.remove('a'))
    expect(result.current.removeError).toContain('삭제하지 못했습니다')

    jest.mocked(anniversaryUseCase.getAnniversaries).mockResolvedValue({ data: [], error: null })
    await act(async () => result.current.remove('a'))
    expect(result.current.removeError).toBeNull()
    expect(result.current.titlesOn(new Date(2027, 0, 5))).toEqual([])
  })
})

it('loads the anniversaries again when the partner changes them', async () => {
  const load = jest.mocked(anniversaryUseCase.getAnniversaries)
  await renderHook(() => useAnniversaries())
  const [options] = jest.mocked(realtimeClient.subscribeToCoupleTable).mock.lastCall ?? []
  expect(options).toMatchObject({ table: 'anniversaries', coupleId: expect.any(String) })

  load.mockClear()
  await act(async () => options?.onUpsert())
  expect(load).toHaveBeenCalledTimes(1)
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
    expect(result.current.saveError).toContain('2개 중 1개')

    await act(async () => result.current.addToCalendar())
    expect(create.mock.calls.map(([saved]) => saved.title)).toEqual(['서울숲', '카페', '카페'])
    expect(new Date(create.mock.calls[2][0].startDatetime)).toEqual(new Date(2027, 0, 9, 14))
    expect(result.current.saveError).toBeNull()
  })
})
