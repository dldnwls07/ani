import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { addDays, format, subDays } from 'date-fns'
import { EMPTY_PREFERENCES } from '@/domain/course/entities/CourseAnswers'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import { useDatePlannerStore } from '@/hooks/useDatePlannerStore'
import { courseSurveyUseCase, datePlannerUseCase } from '@/infrastructure/di/usecases'
import CourseScreen from '../src/app/(tabs)/course'

jest.mock('@/infrastructure/di/usecases', () => ({
  courseSurveyUseCase: { prepare: jest.fn(), savePreferences: jest.fn() },
  datePlannerUseCase: { getAIRecommendation: jest.fn() },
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
const course = {
  title: '성수 산책',
  description: '',
  reason: '',
  verified: true,
  items: [{ time: '12:00', endTime: '13:00', place: '서울숲', recommendation: '', category: 'WALK' }],
}

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }))

async function open({ remaining = 2, date = TOMORROW } = {}) {
  jest.mocked(courseSurveyUseCase.prepare).mockResolvedValue({
    data: {
      preferences: { ...EMPTY_PREFERENCES, foods: ['KOREAN'] },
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
  recommend.mockReset().mockResolvedValue({ data: course, error: null })
  jest.mocked(courseSurveyUseCase.savePreferences).mockResolvedValue({ data: null, error: null })
  useDatePlannerStore.getState().clear()
  useAuthStore.setState({ user: { id: 'me' } as never })
  useCoupleStore.setState({ couple: { id: 'couple' } as never })
})

it('asks with the saved answers filled in and everything else skipped', async () => {
  await open()
  await skipToSummary()
  expect(screen.getByText('한식')).toBeTruthy()

  await press('코스 추천받기 · 오늘 2번 남음')
  expect(recommend).toHaveBeenCalledWith(
    'couple',
    TOMORROW,
    expect.objectContaining({ foods: ['KOREAN'], area: '', budget: null, partnerAvoid: '땅콩' })
  )
  expect(screen.getByText('성수 산책')).toBeTruthy()
})

it('changes one answer from the summary and comes straight back', async () => {
  await open()
  await skipToSummary()
  await press('지역 상관없음, 바꾸기')
  await fireEvent.changeText(screen.getByLabelText('지역'), '성수동')
  await press('다음')
  expect(screen.getByRole('button', { name: '지역 성수동, 바꾸기' })).toBeTruthy()
})

it('keeps the answers and the reason when a course cannot be made', async () => {
  recommend.mockResolvedValue({ data: null, error: '찾지 못했어요' })
  await open()
  await skipToSummary()
  await press(/^코스 추천받기/)
  expect(screen.getByText('찾지 못했어요')).toBeTruthy()
  expect(screen.getByText('한식')).toBeTruthy()
})

it('gives the last course back when another one cannot be made', async () => {
  await open()
  await skipToSummary()
  await press(/^코스 추천받기/)
  recommend.mockResolvedValue({ data: null, error: '찾지 못했어요' })
  await press(/^다시 추천/)
  expect(screen.getByText('성수 산책')).toBeTruthy()
  expect(screen.getByText('찾지 못했어요')).toBeTruthy()

  await act(async () => useDatePlannerStore.getState().dismiss())
  expect(useDatePlannerStore.getState()).toMatchObject({ error: null, result: course })
})

it('starts again from the day tapped on the calendar but keeps the answers', async () => {
  await open()
  await press('다음')
  await fireEvent.changeText(screen.getByLabelText('지역'), '성수동')
  await act(async () => useDatePlannerStore.getState().selectDate(TOMORROW))
  expect(screen.getByText('언제 만나요?')).toBeTruthy()
  await press('다음')
  expect(screen.getByLabelText('지역').props.value).toBe('성수동')
})

it('does not ask when today is used up', async () => {
  await open({ remaining: 0 })
  expect(screen.getByText(/내일 다시/)).toBeTruthy()
  await skipToSummary()
  await press('오늘은 다 썼어요')
  expect(recommend).not.toHaveBeenCalled()
  expect(screen.getByText(/내일 다시/)).toBeTruthy()
})

it('does not go on with a day that has passed', async () => {
  await open({ date: format(subDays(new Date(), 1), 'yyyy-MM-dd') })
  expect(screen.getByRole('button', { name: '다음' })).toBeDisabled()
})

it('drops a course that arrives after signing out', async () => {
  let finish = (_result: { data: typeof course; error: null }) => {}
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
