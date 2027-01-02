// ============================================================
// CoupleUseCase - Couple creation and matching use cases (Pure Application layer)
// ============================================================
import { subMinutes } from 'date-fns'
import { Couple, INVITE_MINUTES, InviteCode } from '@/domain/couple/entities/Couple'
import { ICoupleRepository } from '@/domain/couple/repositories/ICoupleRepository'
import { parseLocalDateString } from '@/domain/shared/localDate'
import { UUID, Result } from '@/domain/shared/types'

function findDateProblem(connectionDate: string): string | null {
  const date = parseLocalDateString(connectionDate)
  if (!date) return '처음 만난 날을 골라 주세요.'
  return date > new Date() ? '처음 만난 날은 오늘이나 지난 날로 골라 주세요.' : null
}

export class CoupleUseCase {
  constructor(private readonly coupleRepository: ICoupleRepository) {}

  /** An invite made earlier that can still be used. */
  async getInvite(creatorId: UUID): Promise<Result<Couple | null>> {
    return this.coupleRepository.findUnusedInvite(creatorId, subMinutes(new Date(), INVITE_MINUTES))
  }

  async createInvite(creatorId: UUID, connectionDate: string): Promise<Result<Couple>> {
    const problem = findDateProblem(connectionDate)
    if (problem !== null) return { data: null, error: problem }

    // A person can own one couple row, so an expired invite would block the new one.
    const cleared = await this.coupleRepository.deleteUnusedInvites(creatorId)
    if (cleared.error !== null) return cleared

    return this.coupleRepository.create({
      inviteCode: InviteCode.generate(),
      partner1Id: creatorId,
      connectionDate,
      themePreference: { primary: '#FF6B6B', secondary: '#4ECDC4' },
      isActive: true,
    })
  }

  async changeConnectionDate(coupleId: UUID, connectionDate: string): Promise<Result<void>> {
    const problem = findDateProblem(connectionDate)
    if (problem !== null) return { data: null, error: problem }
    return this.coupleRepository.updateConnectionDate(coupleId, connectionDate)
  }

  async matchCouple(inviteCode: string, connectionDate: string): Promise<Result<UUID>> {
    if (!InviteCode.isValid(inviteCode)) {
      return { data: null, error: '초대 코드 형식이 올바르지 않습니다.' }
    }
    const problem = findDateProblem(connectionDate)
    if (problem !== null) return { data: null, error: problem }
    return this.coupleRepository.matchPartner(inviteCode, connectionDate)
  }
}
