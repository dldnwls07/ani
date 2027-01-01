// ============================================================
// User domain entity
// ============================================================
import { BaseEntity, UUID } from '@/domain/shared/types'

/** Matches `profiles.nickname VARCHAR(50)`. */
export const MAX_NICKNAME_LENGTH = 50

export interface User extends BaseEntity {
  email: string
  nickname: string
  avatarUrl?: string
  coupleId?: UUID
  statusMessage: string
  statusUpdatedAt: string
}
