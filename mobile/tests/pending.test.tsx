import { act, renderHook } from '@testing-library/react-native'
import { useAuthForm } from '@/hooks/useAuthForm'
import { useDatePlannerStore } from '@/hooks/useDatePlannerStore'
import { getPlaceCategoryLabel } from '@/hooks/wishCategories'
import { authUseCase, datePlannerUseCase } from '@/infrastructure/di/usecases'

jest.mock('@/infrastructure/di/usecases', () => ({
  authUseCase: { signInWithProvider: jest.fn() },
  datePlannerUseCase: { getAIRecommendation: jest.fn() },
}))

it('marks only the pressed sign-in button as working', async () => {
  let finish = (_result: { data: null; error: string }) => {}
  jest
    .mocked(authUseCase.signInWithProvider)
    .mockReturnValue(new Promise((resolve) => (finish = resolve)))
  const { result } = await renderHook(() => useAuthForm({ onAuthenticated: () => {} }))

  await act(async () => void result.current.signInWithProvider('kakao'))
  expect(result.current).toMatchObject({ pending: 'kakao', loading: true })

  await act(async () => finish({ data: null, error: '실패' }))
  expect(result.current).toMatchObject({ pending: null, loading: false, error: '실패' })
})

it('keeps the reason of a failed date course until it is dismissed', async () => {
  const planner = useDatePlannerStore.getState
  jest.spyOn(console, 'error').mockImplementation(() => {})
  jest.mocked(datePlannerUseCase.getAIRecommendation).mockRejectedValue(new Error('offline'))

  await planner().generate('couple', '2027-01-02')
  expect(planner()).toMatchObject({ isGenerating: false, result: null })
  expect(planner().error).toBeTruthy()

  planner().clear()
  expect(planner().error).toBeNull()
})

it('names place categories in Korean and leaves unknown ones as they are', () => {
  expect(['EXHIBITION', 'WALK', '분식'].map(getPlaceCategoryLabel)).toEqual(['전시', '산책', '분식'])
})
