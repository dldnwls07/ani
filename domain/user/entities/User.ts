// ============================================================
// User domain entity
// ============================================================
import { BaseEntity, UUID } from '@/domain/shared/types'

export interface User extends BaseEntity {
  email: string
  nickname: string
  avatarUrl?: string
  coupleId?: UUID
  statusMessage: string
  statusUpdatedAt: string
}
