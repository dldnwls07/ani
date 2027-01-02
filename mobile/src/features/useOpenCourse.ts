import { useRouter } from 'expo-router'
import { formatLocalDate } from '@/domain/shared/localDate'
import { useDatePlannerStore } from '@/hooks/useDatePlannerStore'

/** Opens the course tab with the day filled in. */
export function useOpenCourse() {
  const router = useRouter()
  const selectDate = useDatePlannerStore((s) => s.selectDate)
  return (day: Date) => {
    selectDate(formatLocalDate(day))
    router.navigate('/course')
  }
}
