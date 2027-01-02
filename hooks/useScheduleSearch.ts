import { useEffect, useState } from 'react'
import { ScheduleSearchResult } from '@/domain/schedule/utils/search'
import { Result } from '@/domain/shared/types'
import { scheduleUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useCoupleStore } from './useCoupleStore'

/** Long enough to skip the letters of a word, and the steps of composing a Korean syllable. */
export const SEARCH_DELAY_MS = 300

type Answer = Result<ScheduleSearchResult> & { readonly query: string }

/** Finds the couple's schedules while the person types. */
export function useScheduleSearch() {
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const [text, setText] = useState('')
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [retryCount, setRetryCount] = useState(0)
  const query = text.trim()

  useEffect(() => {
    if (!coupleId || !query) return
    let active = true
    const timer = setTimeout(async () => {
      const result = await attempt(
        () => scheduleUseCase.searchSchedules(coupleId, query),
        '잠시 후 다시 시도해 주세요.'
      )
      if (active) setAnswer({ ...result, query })
    }, SEARCH_DELAY_MS)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [coupleId, query, retryCount])

  // The last answer stays while the next one is on its way, so the list does not flicker.
  const shown = query ? answer : null
  return {
    text,
    setText,
    upcoming: shown?.data?.upcoming ?? [],
    past: shown?.data?.past ?? [],
    error: shown && shown.error !== null ? `일정을 찾지 못했습니다: ${shown.error}` : null,
    isSearching: query !== '' && answer?.query !== query,
    retry: () => {
      setAnswer(null)
      setRetryCount((count) => count + 1)
    },
  }
}
