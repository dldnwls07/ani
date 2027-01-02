import { useRouter } from 'expo-router'
import { format } from 'date-fns'
import { useDatePlannerStore } from '@/hooks/useDatePlannerStore'

/** Opens the course tab with the day filled in. */
export function useOpenCourse() {
  const router = useRouter()
  const selectDate = useDatePlannerStore((s) => s.selectDate)
  return (day: Date) => {
    selectDate(format(day, 'yyyy-MM-dd'))
    router.navigate('/course')
  }
}
