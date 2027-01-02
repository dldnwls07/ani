// ============================================================
// AnniversaryUseCase - Dates the couple saves themselves (Pure Application layer)
// ============================================================
import { Anniversary } from '@/domain/couple/entities/Anniversary'
import { IAnniversaryRepository } from '@/domain/couple/repositories/IAnniversaryRepository'
import { parseLocalDateString } from '@/domain/shared/localDate'
import { UUID, Result } from '@/domain/shared/types'

const MAX_TITLE_LENGTH = 100

export class AnniversaryUseCase {
  constructor(private readonly anniversaryRepository: IAnniversaryRepository) {}

  async getAnniversaries(coupleId: UUID): Promise<Result<readonly Anniversary[]>> {
    return this.anniversaryRepository.findByCoupleId(coupleId)
  }

  async addAnniversary(anniversary: Omit<Anniversary, 'id'>): Promise<Result<Anniversary>> {
    const title = anniversary.title.trim()
    if (!title || title.length > MAX_TITLE_LENGTH) {
      return { data: null, error: `이름은 1~${MAX_TITLE_LENGTH}자로 입력해 주세요.` }
    }
    if (!parseLocalDateString(anniversary.date)) {
      return { data: null, error: '올바른 날짜를 선택해 주세요.' }
    }
    return this.anniversaryRepository.create({ ...anniversary, title })
  }

  async deleteAnniversary(id: UUID): Promise<Result<void>> {
    return this.anniversaryRepository.delete(id)
  }
}
