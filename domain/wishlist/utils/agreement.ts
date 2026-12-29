import { UUID } from '@/domain/shared/types'

export function withAgreement(agreedBy: UUID[], userId: UUID, agrees: boolean): UUID[] {
  const others = agreedBy.filter((id) => id !== userId)
  return agrees ? [...others, userId] : others
}
