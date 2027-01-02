// ============================================================
// CoupleUseCase - Couple creation and matching use cases (Pure Application layer)
// ============================================================
import { InviteCode } from '@/domain/couple/entities/Couple'
import { ICoupleRepository } from '@/domain/couple/repositories/ICoupleRepository'
import { parseLocalDateString } from '@/domain/shared/localDate'
import { UUID, Result } from '@/domain/shared/types'

export class CoupleUseCase {
  constructor(private readonly coupleRepository: ICoupleRepository) {}

  async createCouple(
    partner1Id: UUID,
    connectionDate: string
  ): Promise<Result<{ coupleId: UUID; inviteCode: string }>> {
    if (!parseLocalDateString(connectionDate)) {
      return { data: null, error: '처음 만난 날을 골라 주세요.' }
    }
    const code = InviteCode.generate()

    const { data, error } = await this.coupleRepository.create({
      inviteCode: code,
      partner1Id,
      connectionDate,
      themePreference: { primary: '#FF6B6B', secondary: '#4ECDC4' },
      isActive: true,
    })

    if (error !== null) return { data: null, error }
    return { data: { coupleId: data.id, inviteCode: data.inviteCode }, error: null }
  }

  async matchCouple(inviteCode: string): Promise<Result<UUID>> {
    if (!InviteCode.isValid(inviteCode)) {
      return { data: null, error: '초대 코드 형식이 올바르지 않습니다.' }
    }

    return this.coupleRepository.matchPartner(inviteCode)
  }
}
