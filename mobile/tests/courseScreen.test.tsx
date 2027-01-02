import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { addDays, format, subDays } from 'date-fns'
import type { Recommendation } from '@/domain/course/entities/DateCourse'
import { type DatePreferences, EMPTY_PREFERENCES } from '@/domain/course/entities/CourseAnswers'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import { useDatePlannerStore } from '@/hooks/useDatePlannerStore'
import {
  courseSurveyUseCase,
  datePlannerUseCase,
  placeSearchUseCase,
  scheduleUseCase,
} from '@/infrastructure/di/usecases'
import CourseScreen from '../src/app/(tabs)/course'

jest.mock('@/infrastructure/di/usecases', () => ({
  courseSurveyUseCase: { prepare: jest.fn(), savePreferences: jest.fn() },
  datePlannerUseCase: { getAIRecommendation: jest.fn(), swapPlace: jest.fn() },
  placeSearchUseCase: { findNearby: jest.fn() },
  scheduleUseCase: { createSchedule: jest.fn() },
}))
jest.mock('expo-router', () => ({
  useFocusEffect: jest.fn(),
  useRouter: () => ({ navigate: jest.fn() }),
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

const TOMORROW = format(addDays(new Date(), 1), 'yyyy-MM-dd')
const recommend = jest.mocked(datePlannerUseCase.getAIRecommendation)
const swap = jest.mocked(datePlannerUseCase.swapPlace)
const nearby = jest.mocked(placeSearchUseCase.findNearby)
const createSchedule = jest.mocked(scheduleUseCase.createSchedule)
const stop = (time: string, place: string) => ({
  time: `${time}:00`,
  endTime: `${time}:50`,
  place,
  proposedName: place,
  recommendation: '',
  category: 'CAFE',
  lat: 37.5,
  lng: 127,
})
const makeCourse = (): Recommendation => ({
  id: { day: '2027-01-02', number: 1 },
  swapsLeft: 3,
  courses: [
    {
      theme: '조용한 산책',
      title: '성수 산책',
      description: '',
      reason: '',
      area: '성수동',
      items: [stop('12', '서울숲'), stop('14', '어니언 성수')],
    },
    {
      theme: '전시',
      title: '성수 전시',
      description: '',
      reason: '',
      area: '성수동',
      items: [stop('12', '대림창고')],
    },
  ],
})
let course = makeCourse()

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }))

const SAVED = { ...EMPTY_PREFERENCES, foods: ['KOREAN' as const] }

/** Opens the tab as somebody who has answered before, unless `preferences` says otherwise. */
async function open({ remaining = 2, date = TOMORROW, preferences = SAVED as DatePreferences } = {}) {
  jest.mocked(courseSurveyUseCase.prepare).mockResolvedValue({
    data: {
      preferences,
      partnerAvoid: '땅콩',
      remaining,
    },
    error: null,
  })
  useDatePlannerStore.getState().selectDate(date)
  await render(<CourseScreen />)
}

async function skipToSummary() {
  for (let i = 0; i < 6; i += 1) await press(/^(다음|건너뛰기)$/)
}

beforeEach(() => {
  course = makeCourse()
  nearby.mockReset().mockResolvedValue({
    data: [{ name: '새로운카페', address: '서울 성동구', source: 'kakao', lat: 37.6, lng: 127 }],
    error: null,
  })
  swap.mockReset()
  createSchedule.mockReset().mockResolvedValue({ data: null, error: null } as never)
  recommend.mockReset().mockResolvedValue({ data: course, error: null })
  jest.mocked(courseSurveyUseCase.savePreferences).mockResolvedValue({ data: undefined, error: null })
  useDatePlannerStore.getState().clear()
  useAuthStore.setState({ user: { id: 'me' } as never })
  useCoupleStore.setState({ couple: { id: 'couple' } as never })
})

it('asks everything the first time, and every question can be skipped', async () => {
  await open({ preferences: EMPTY_PREFERENCES })
  expect(screen.getByText('질문 1/6')).toBeOnTheScreen()
  await skipToSummary()
  expect(screen.getByText('이대로 찾아볼까요?')).toBeOnTheScreen()
})

it('starts at the summary with the saved answers the next time', async () => {
  await open()
  expect(screen.getByText('한식')).toBeOnTheScreen()

  await press('코스 추천받기 · 오늘 2번 남음')
  expect(recommend).toHaveBeenCalledWith(
    'couple',
    TOMORROW,
    expect.objectContaining({ foods: ['KOREAN'], area: '', budget: null, partnerAvoid: '땅콩' })
  )
  expect(screen.getByText('성수 산책')).toBeOnTheScreen()
})

it('changes one answer from the summary and comes straight back', async () => {
  await open()
  await press('지역 상관없음, 바꾸기')
  await fireEvent.changeText(screen.getByLabelText('지역'), '성수동')
  await press('완료')
  expect(screen.getByRole('button', { name: '지역 성수동, 바꾸기' })).toBeOnTheScreen()
})

it('keeps the answers and the reason when a course cannot be made', async () => {
  recommend.mockResolvedValue({ data: null, error: '찾지 못했어요' })
  await open()
  await press(/^코스 추천받기/)
  expect(screen.getByText('찾지 못했어요')).toBeOnTheScreen()
  expect(screen.getByText('한식')).toBeOnTheScreen()
})

it('gives the last course back when another one cannot be made', async () => {
  await open()
  await press(/^코스 추천받기/)
  recommend.mockResolvedValue({ data: null, error: '찾지 못했어요' })
  await press(/^다시 추천/)
  expect(screen.getByText('성수 산책')).toBeOnTheScreen()
  expect(screen.getByText('찾지 못했어요')).toBeOnTheScreen()

  await act(async () => useDatePlannerStore.getState().dismiss())
  expect(useDatePlannerStore.getState()).toMatchObject({ error: null, result: course })
})

it('starts again from the day tapped on the calendar but keeps the answers', async () => {
  await open({ preferences: EMPTY_PREFERENCES })
  await press('다음')
  await fireEvent.changeText(screen.getByLabelText('지역'), '성수동')
  await act(async () => useDatePlannerStore.getState().selectDate(TOMORROW))
  expect(screen.getByText('언제 만나요?')).toBeOnTheScreen()
  await press('다음')
  expect(screen.getByLabelText('지역').props.value).toBe('성수동')
})

it('does not ask when today is used up', async () => {
  await open({ remaining: 0, preferences: EMPTY_PREFERENCES })
  expect(screen.getByText(/내일 다시/)).toBeOnTheScreen()
  await skipToSummary()
  await press('오늘은 다 썼어요')
  expect(recommend).not.toHaveBeenCalled()
  expect(screen.getByText(/내일 다시/)).toBeOnTheScreen()
})

it('does not go on with a day that has passed', async () => {
  await open({ date: format(subDays(new Date(), 1), 'yyyy-MM-dd') })
  expect(screen.getByText('언제 만나요?')).toBeOnTheScreen()
  expect(screen.getByRole('button', { name: '완료' })).toBeDisabled()
})

it('drops a course that arrives after signing out', async () => {
  let finish: (result: { data: Recommendation; error: null }) => void = () => {}
  recommend.mockReturnValue(new Promise((resolve) => (finish = resolve)))
  const planner = useDatePlannerStore.getState
  const pending = planner().generate('couple', TOMORROW)
  planner().clear()
  await act(async () => {
    finish({ data: course, error: null })
    await pending
  })
  expect(planner().result).toBeNull()
})

async function openResult() {
  await open()
  await press(/^코스 추천받기/)
}

it('shows the other courses and says when there are fewer than three', async () => {
  await openResult()
  expect(screen.getByText(/2개뿐/)).toBeOnTheScreen()
  await press('2. 전시')
  expect(screen.getByText('성수 전시')).toBeOnTheScreen()
  expect(screen.queryByText('성수 산책')).toBeNull()
})

it('puts a place from the list into the course without using the AI', async () => {
  await openResult()
  await fireEvent.press(screen.getAllByRole('button', { name: '다른 곳 보기' })[1])
  expect(screen.getByText(/먹고 싶다고 한 음식/)).toBeOnTheScreen()
  expect(screen.getByText(/직접 확인해 주세요/)).toBeOnTheScreen()
  expect(nearby).toHaveBeenCalledWith('성수동', 'CAFE', ['KOREAN'])
  await fireEvent.press(screen.getByText('식당'))
  await press(/^새로운카페/)
  expect(screen.getByText('새로운카페')).toBeOnTheScreen()
  expect(screen.queryByText('어니언 성수')).toBeNull()
  expect(swap).not.toHaveBeenCalled()
  expect(screen.queryByText(/먹고 싶다고 한 음식/)).toBeNull()
})

it('asks the AI for one place and keeps the remaining count when nothing was found', async () => {
  swap.mockResolvedValue({ data: { item: null, message: '찾지 못했어요', swapsLeft: 3 }, error: null })
  await openResult()
  await fireEvent.press(screen.getAllByRole('button', { name: '다른 곳 보기' })[0])
  expect(screen.getByRole('button', { name: '이 장소만 바꾸기' })).toBeDisabled()
  await press('더 조용한 곳')
  await press('이 장소만 바꾸기')
  expect(screen.getAllByText('찾지 못했어요').length).toBeGreaterThan(0)
  expect(screen.getByText('3번 남음')).toBeOnTheScreen()

  swap.mockResolvedValue({ data: null, error: 'AI 서비스가 지금 요청을 처리할 수 없습니다.' })
  await press('이 장소만 바꾸기')
  expect(screen.getAllByText('AI 서비스가 지금 요청을 처리할 수 없습니다.').length).toBeGreaterThan(0)
  expect(screen.getByText('3번 남음')).toBeOnTheScreen()

  swap.mockResolvedValue({
    data: { item: stop('12', '조용한숲'), message: null, swapsLeft: 2 },
    error: null,
  })
  await press('이 장소만 바꾸기')
  expect(screen.getByText('조용한숲')).toBeOnTheScreen()
  expect(screen.queryByText('서울숲')).toBeNull()
  expect(screen.queryByText('이 장소만 바꾸기')).toBeNull()
})

it('offers the route once the course is in the calendar, and no more changes', async () => {
  await openResult()
  await press('캘린더에 담기')
  expect(createSchedule).toHaveBeenCalledTimes(2)
  expect(createSchedule.mock.calls[0][0].locationData).toEqual({ name: '서울숲' })
  expect(screen.getByText('캘린더에 담았어요')).toBeOnTheScreen()
  expect(screen.getByRole('button', { name: '카카오맵에서 경로 보기' })).toBeOnTheScreen()
  expect(screen.queryByRole('button', { name: '다른 곳 보기' })).toBeNull()
  expect(screen.queryByRole('button', { name: '2. 전시' })).toBeNull()

  await act(async () => useDatePlannerStore.getState().selectDate(TOMORROW))
  expect(screen.getByText('이대로 찾아볼까요?')).toBeOnTheScreen()
})

it('drops a swap and a save that finish after the course was left', async () => {
  const planner = useDatePlannerStore.getState
  useDatePlannerStore.setState({ result: course, targetDate: TOMORROW })
  let finish: (result: Awaited<ReturnType<typeof swap>>) => void = () => {}
  swap.mockReturnValue(new Promise((resolve) => (finish = resolve)))
  const pending = planner().swapPlace(0, { reasons: ['QUIETER'], text: '' })
  planner().selectDate(format(addDays(new Date(), 2), 'yyyy-MM-dd'))
  finish({ data: { item: stop('12', '늦은곳'), message: null, swapsLeft: 2 }, error: null })
  await act(async () => void (await pending))
  expect(planner()).toMatchObject({ result: null, isSwapping: false })

  useDatePlannerStore.setState({ result: makeCourse() })
  planner().markSaved(course)
  expect(planner().isSaved).toBe(false)
})

it('accepts custom other answers in multi- and single-select questions and forwards preferredMap', async () => {
  useAuthStore.setState({ user: { id: 'me', preferredMap: 'KAKAO' } as never })
  await open({ preferences: EMPTY_PREFERENCES })
  expect(screen.getByRole('progressbar')).toBeOnTheScreen()
  await press('다음')
  await press('건너뛰기')

  await press('기타 (직접 쓰기)')
  await fireEvent.changeText(screen.getByLabelText('직접 쓰기'), '빈티지한')
  await press('다음')

  await press('기타 (직접 쓰기)')
  await fireEvent.changeText(screen.getByLabelText('직접 쓰기'), '브런치')
  await press('다음')

  await press('기타 (직접 쓰기)')
  await fireEvent.changeText(screen.getByLabelText('직접 쓰기'), '3만 원 안쪽')
  await press('다음')

  await press('기타 (직접 쓰기)')
  await fireEvent.changeText(screen.getByLabelText('직접 쓰기'), '자전거')
  await press('다음')

  expect(screen.getByRole('button', { name: '분위기 빈티지한, 바꾸기' })).toBeOnTheScreen()
  expect(screen.getByRole('button', { name: '음식 브런치, 바꾸기' })).toBeOnTheScreen()
  expect(screen.getByRole('button', { name: '예산 3만 원 안쪽, 바꾸기' })).toBeOnTheScreen()
  expect(screen.getByRole('button', { name: '이동 자전거, 바꾸기' })).toBeOnTheScreen()

  await press('코스 추천받기 · 오늘 2번 남음')
  expect(recommend).toHaveBeenCalledWith(
    'couple',
    TOMORROW,
    expect.objectContaining({
      moodOther: '빈티지한',
      foodOther: '브런치',
      budget: null,
      budgetOther: '3만 원 안쪽',
      transport: null,
      transportOther: '자전거',
    }),
    'KAKAO'
  )

  await fireEvent.press(screen.getAllByRole('button', { name: '다른 곳 보기' })[0])
  expect(nearby).toHaveBeenCalledWith('성수동', 'CAFE', [], 'KAKAO')
  swap.mockResolvedValue({ data: { item: null, message: '없음', swapsLeft: 2 }, error: null })
  await press('더 조용한 곳')
  await press('이 장소만 바꾸기')
  expect(swap).toHaveBeenCalledWith(expect.objectContaining({ preferredMap: 'KAKAO' }))
})
