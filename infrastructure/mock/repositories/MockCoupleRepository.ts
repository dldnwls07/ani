import { Couple } from '@/domain/couple/entities/Couple'
import { ICoupleRepository } from '@/domain/couple/repositories/ICoupleRepository'
import { UUID, Result } from '@/domain/shared/types'

export class MockCoupleRepository implements ICoupleRepository {
  private couples: Couple[] = [
    {
      id: '00000000-0000-0000-0000-000000000001' as UUID,
      inviteCode: 'MOCK12',
      partner1Id: '00000000-0000-0000-0000-000000000001' as UUID,
      partner2Id: '00000000-0000-0000-0000-000000000002' as UUID,
      connectionDate: '2024-01-01',
      themePreference: { primary: '#FF6B6B', secondary: '#4ECDC4' },
      isActive: true,
      createdAt: new Date().toISOString()
    }
  ]

  async findById(id: UUID): Promise<Result<Couple>> {
    const couple = this.couples.find(c => c.id === id)
    if (!couple) return { data: null, error: '커플 정보를 찾을 수 없습니다.' }
    return { data: couple, error: null }
  }

  async create(couple: Omit<Couple, 'id' | 'createdAt'>): Promise<Result<Couple>> {
    const newCouple: Couple = {
      ...couple,
      // The second partner only ever joins through matchPartner.
      partner2Id: undefined,
      id: crypto.randomUUID() as UUID,
      createdAt: new Date().toISOString()
    }
    this.couples.push(newCouple)
    return { data: newCouple, error: null }
  }

  async findUnusedInvite(creatorId: UUID, since: Date): Promise<Result<Couple | null>> {
    const invite = this.couples.find(
      c => c.partner1Id === creatorId && !c.partner2Id && new Date(c.createdAt) >= since
    )
    return { data: invite ?? null, error: null }
  }

  async deleteUnusedInvites(creatorId: UUID): Promise<Result<void>> {
    this.couples = this.couples.filter(c => c.partner1Id !== creatorId || c.partner2Id)
    return { data: undefined, error: null }
  }

  async updateConnectionDate(id: UUID, connectionDate: string): Promise<Result<void>> {
    this.couples = this.couples.map(c => (c.id === id ? { ...c, connectionDate } : c))
    return { data: undefined, error: null }
  }

  async matchPartner(inviteCode: string, connectionDate: string): Promise<Result<UUID>> {
    const couple = this.couples.find(c => c.inviteCode === inviteCode && !c.partner2Id)
    if (!couple) return { data: null, error: '유효하지 않거나 만료된 초대 코드입니다.' }
    if (couple.connectionDate !== connectionDate) return { data: null, error: '처음 만난 날이 달라요.' }
    return { data: couple.id, error: null }
  }
}
