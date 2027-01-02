// ============================================================
// User domain entity
// ============================================================
import { BaseEntity, UUID } from '@/domain/shared/types'

/** Matches `profiles.nickname VARCHAR(50)`. */
export const MAX_NICKNAME_LENGTH = 50

export const MAP_PROVIDERS = ['NAVER', 'KAKAO'] as const
export type MapProvider = (typeof MAP_PROVIDERS)[number]
export const DEFAULT_MAP_PROVIDER: MapProvider = 'NAVER'

export function isMapProvider(value: unknown): value is MapProvider {
  return value === 'NAVER' || value === 'KAKAO'
}

export function toPlaceSource(map: MapProvider): 'naver' | 'kakao' {
  return map === 'NAVER' ? 'naver' : 'kakao'
}

export interface User extends BaseEntity {
  readonly email: string
  readonly nickname: string
  readonly avatarUrl?: string
  readonly coupleId?: UUID
  readonly statusMessage: string
  readonly statusUpdatedAt: string
  readonly preferredMap?: MapProvider
}
