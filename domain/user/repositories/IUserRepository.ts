// ============================================================
// IUserRepository - User Profile repository interface (Domain layer)
// ============================================================
import { User } from '@/domain/user/entities/User'
import { UUID, Result } from '@/domain/shared/types'

export interface IUserRepository {
  findById(id: UUID): Promise<Result<User>>
  ensureProfile(input: { id: UUID; email: string; nickname: string }): Promise<Result<User>>
  updateStatus(id: UUID, message: string): Promise<Result<void>>
}
