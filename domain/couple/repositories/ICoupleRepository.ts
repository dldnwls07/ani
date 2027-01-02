// ============================================================
// ICoupleRepository - Couple domain repository interface
// ============================================================
import { Couple } from '@/domain/couple/entities/Couple'
import { UUID, Result } from '@/domain/shared/types'

export interface ICoupleRepository {
  findById(id: UUID): Promise<Result<Couple>>
  create(couple: Omit<Couple, 'id' | 'createdAt'>): Promise<Result<Couple>>
  /** The newest invite of this person that nobody has used, if it was made after `since`. */
  findUnusedInvite(creatorId: UUID, since: Date): Promise<Result<Couple | null>>
  deleteUnusedInvites(creatorId: UUID): Promise<Result<void>>
  updateConnectionDate(id: UUID, connectionDate: string): Promise<Result<void>>
  /** Fails unless both partners picked the same first day. */
  matchPartner(inviteCode: string, connectionDate: string): Promise<Result<UUID>>
}
