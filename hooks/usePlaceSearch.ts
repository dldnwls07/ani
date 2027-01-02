import { useEffect, useState } from 'react'
import type { Place } from '@/domain/course/entities/DateCourse'
import type { Result } from '@/domain/shared/types'
import { placeSearchUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'

/** Long enough to skip the steps of composing a Korean syllable. */
export const PLACE_SEARCH_DELAY_MS = 300

type Answer = Result<readonly Place[]> & { readonly query: string }

/** Searches map places while the person types. Results are discarded when the view unmounts. */
export function usePlaceSearch(initialText = '') {
  const [text, setText] = useState(initialText)
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [retryCount, setRetryCount] = useState(0)
  const query = text.replace(/\s+/g, ' ').trim()

  useEffect(() => {
    if (!query) return
    let active = true
    const timer = setTimeout(async () => {
      const result = await attempt(
        () => placeSearchUseCase.search(query),
        '장소를 불러오지 못했습니다.'
      )
      if (active) setAnswer({ ...result, query })
    }, PLACE_SEARCH_DELAY_MS)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [query, retryCount])

  const shown = query ? answer : null
  return {
    text,
    setText,
    query,
    places: shown?.data ?? [],
    error: answer?.query === query && answer.error !== null ? answer.error : null,
    isSearching: query !== '' && answer?.query !== query,
    retry: () => {
      setAnswer(null)
      setRetryCount((count) => count + 1)
    },
  }
}
