import { Anniversary } from '@/domain/couple/entities/Anniversary'
import { UUID, Result } from '@/domain/shared/types'

export interface IAnniversaryRepository {
  findByCoupleId(coupleId: UUID): Promise<Result<readonly Anniversary[]>>
  create(anniversary: Omit<Anniversary, 'id'>): Promise<Result<Anniversary>>
  delete(id: UUID): Promise<Result<void>>
}
