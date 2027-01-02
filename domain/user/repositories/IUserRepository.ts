// ============================================================
// IUserRepository - User Profile repository interface (Domain layer)
// ============================================================
import { User } from '@/domain/user/entities/User'
import { UUID, Result } from '@/domain/shared/types'

export interface IUserRepository {
  /** Null when the account has no profile yet. */
  findById(id: UUID): Promise<Result<User | null>>
  ensureProfile(input: { id: UUID; email: string; nickname: string }): Promise<Result<User>>
  updateNickname(id: UUID, nickname: string): Promise<Result<void>>
  updateStatus(id: UUID, message: string): Promise<Result<void>>
}
