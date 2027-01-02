// ============================================================
// PlaceSearchUseCase - Places straight from the map services (Pure Application layer)
// ============================================================
import type { CourseFood } from '@/domain/course/entities/CourseAnswers'
import { MAX_PLACE_QUERY_LENGTH, type Place, type PlaceKind } from '@/domain/course/entities/DateCourse'
import type { IApiClient } from '@/domain/shared/ports/IApiClient'
import type { Result } from '@/domain/shared/types'
import type { MapProvider } from '@/domain/user/entities/User'

export class PlaceSearchUseCase {
  constructor(private readonly apiClient: IApiClient) {}

  findNearby(
    area: string,
    kind: PlaceKind,
    foods: readonly CourseFood[],
    preferredMap?: MapProvider
  ): Promise<Result<readonly Place[]>> {
    return this.request('/api/places/nearby', {
      area,
      kind,
      foods,
      ...(preferredMap && { preferredMap }),
    })
  }

  search(query: string): Promise<Result<readonly Place[]>> {
    const trimmed = query.replace(/\s+/g, ' ').trim()
    if (!trimmed) return Promise.resolve({ data: [], error: null })
    if (trimmed.length > MAX_PLACE_QUERY_LENGTH) {
      return Promise.resolve({ data: null, error: '검색어가 너무 깁니다.' })
    }
    return this.request('/api/places/search', { query: trimmed })
  }

  /** In the order of the names, with null for the ones not on the map. */
  locate(names: readonly string[]): Promise<Result<readonly (Place | null)[]>> {
    return this.request('/api/places/locate', { names })
  }

  private async request<T>(path: string, body: object): Promise<Result<T>> {
    const { data, error } = await this.apiClient.post<{ data?: T }>(path, body)
    return error || !data?.data
      ? { data: null, error: error ?? '장소를 불러오지 못했습니다.' }
      : { data: data.data, error: null }
  }
}
