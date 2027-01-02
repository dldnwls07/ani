// ============================================================
// User domain entity
// ============================================================
import { BaseEntity, UUID } from '@/domain/shared/types'

/** Matches `profiles.nickname VARCHAR(50)`. */
export const MAX_NICKNAME_LENGTH = 50

export interface User extends BaseEntity {
  readonly email: string
  readonly nickname: string
  readonly avatarUrl?: string
  readonly coupleId?: UUID
  readonly statusMessage: string
  readonly statusUpdatedAt: string
}
