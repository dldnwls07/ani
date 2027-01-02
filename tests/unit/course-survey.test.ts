import { afterEach, describe, expect, it, vi } from 'vitest'
import { CourseSurveyUseCase } from '@/application/course/usecases/CourseSurveyUseCase'
import {
  EMPTY_ANSWERS,
  EMPTY_PREFERENCES,
  hasPreferences,
  parseCourseAnswers,
  SavedDatePreferences,
} from '@/domain/course/entities/CourseAnswers'
import { getFreeRanges } from '@/domain/course/utils/freeTime'

const hours = (start: number, end: number) => ({ start: start * 60, end: end * 60 })

describe('CourseSurveyUseCase', () => {
  const countOn = vi.fn(async () => ({ data: 1, error: null }))
  const save = vi.fn(async () => ({ data: undefined, error: null }))
  const withSaved = (rows: SavedDatePreferences[]) =>
    new CourseSurveyUseCase({ findVisible: async () => ({ data: rows, error: null }), save }, { countOn })

  afterEach(() => vi.useRealTimers())

  it('fills in my own answers and only what the partner avoids', async () => {
    const mine = { ...EMPTY_PREFERENCES, avoid: '회' }
    const { data } = await withSaved([
      { ...EMPTY_PREFERENCES, userId: 'partner', avoid: '땅콩', moods: ['LIVELY'] },
      { ...mine, userId: 'me' },
    ]).prepare('me')
    expect(data).toEqual({ preferences: mine, partnerAvoid: '땅콩', remaining: 2 })
  })

  it('counts the day in Korean time', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-02T15:30:00Z') })
    await withSaved([]).prepare('me')
    expect(countOn).toHaveBeenLastCalledWith('me', '2027-01-03')
  })

  it('does not save the area or the partner with the lasting answers', async () => {
    const answers = { ...EMPTY_ANSWERS, area: '성수동', partnerAvoid: '땅콩' }
    await withSaved([]).savePreferences('me', answers)
    expect(save).toHaveBeenCalledWith('me', EMPTY_PREFERENCES)
  })
})

describe('parseCourseAnswers', () => {
  it('accepts skipped questions and tidies text', () => {
    expect(parseCourseAnswers(undefined)).toEqual(EMPTY_ANSWERS)
    expect(parseCourseAnswers({ area: '  성수동\n\n카페  ' })?.area).toBe('성수동 카페')
  })

  it('parses custom other fields, clears single-choice other when preset is picked, and counts them in hasPreferences', () => {
    const custom = parseCourseAnswers({
      moodOther: '  빈티지한  ',
      foodOther: '브런치',
      budgetOther: '3만 원 안쪽',
      transportOther: '자전거',
    })
    expect(custom).toMatchObject({
      moodOther: '빈티지한',
      foodOther: '브런치',
      budgetOther: '3만 원 안쪽',
      transportOther: '자전거',
    })
    expect(hasPreferences({ ...EMPTY_PREFERENCES, moodOther: '빈티지한' })).toBe(true)

    const withPreset = parseCourseAnswers({
      budget: 'UNDER_50K',
      budgetOther: '3만 원 안쪽',
      transport: 'WALK',
      transportOther: '자전거',
    })
    expect(withPreset).toMatchObject({ budgetOther: '', transportOther: '' })
    expect(parseCourseAnswers({ moodOther: '가'.repeat(41) })).toBeNull()
  })
})

describe('getFreeRanges', () => {
  it('cuts schedules and the past out of the chosen hours and ignores short gaps', () => {
    expect(getFreeRanges(null, [hours(14, 16)])).toEqual([hours(11, 14), hours(16, 22)])
    expect(getFreeRanges('AFTERNOON', [hours(12.5, 15), hours(13, 14)])).toEqual([hours(15, 18)])
    expect(getFreeRanges('EVENING', [], 21.5 * 60)).toEqual([])
  })
})
