// ============================================================
// SessionBootstrapUseCase - Real session hydration & profile bootstrap
// Pure Application layer (depends only on Domain interfaces)
// ============================================================
import { Couple } from '@/domain/couple/entities/Couple'
import { ICoupleRepository } from '@/domain/couple/repositories/ICoupleRepository'
import { Result, UUID } from '@/domain/shared/types'
import { User } from '@/domain/user/entities/User'
import { IAuthRepository } from '@/domain/user/repositories/IAuthRepository'
import { IUserRepository } from '@/domain/user/repositories/IUserRepository'

export interface HydratedSession {
  status: 'authenticated' | 'unauthenticated'
  user: User | null
  couple: Couple | null
  partner: User | null
}

function deriveFallbackNickname(
  userMetadata?: Record<string, unknown>,
  email?: string
): string {
  const metaNick = userMetadata?.nickname
  if (typeof metaNick === 'string' && metaNick.trim().length > 0) {
    return metaNick.trim().slice(0, 50)
  }
  const metaName = userMetadata?.full_name ?? userMetadata?.name
  if (typeof metaName === 'string' && metaName.trim().length > 0) {
    return metaName.trim().slice(0, 50)
  }
  if (email && email.includes('@')) {
    const prefix = email.split('@')[0].trim()
    if (prefix.length > 0) return prefix.slice(0, 50)
  }
  return '사용자'
}

export class SessionBootstrapUseCase {
  constructor(
    private readonly authRepository: IAuthRepository,
    private readonly userRepository: IUserRepository,
    private readonly coupleRepository: ICoupleRepository
  ) {}

  async hydrateSession(): Promise<Result<HydratedSession>> {
    const { data: session, error: sessionError } = await this.authRepository.getSession()
    if (sessionError) {
      return { data: null, error: sessionError }
    }
    if (!session) {
      return {
        data: { status: 'unauthenticated', user: null, couple: null, partner: null },
        error: null,
      }
    }

    const email = session.user.email ?? ''
    const { data: existingProfile, error: profileError } = await this.userRepository.findById(
      session.user.id
    )

    if (profileError) {
      return { data: null, error: profileError }
    }

    let profile = existingProfile
    if (!profile) {
      const nickname = deriveFallbackNickname(session.user.userMetadata, email)
      const ensured = await this.userRepository.ensureProfile({
        id: session.user.id,
        email,
        nickname,
      })
      if (ensured.error || !ensured.data) {
        return {
          data: null,
          error: ensured.error ?? '프로필을 생성하지 못했습니다.',
        }
      }
      profile = ensured.data
    }

    const hydratedUser: User = {
      ...profile,
      email: profile.email || email,
    }

    if (!hydratedUser.coupleId) {
      return {
        data: { status: 'authenticated', user: hydratedUser, couple: null, partner: null },
        error: null,
      }
    }

    const { data: couple, error: coupleError } = await this.coupleRepository.findById(
      hydratedUser.coupleId
    )
    if (coupleError || !couple) {
      return {
        data: null,
        error: coupleError ?? '커플 정보를 불러오지 못했습니다.',
      }
    }

    const partnerId =
      couple.partner1Id === hydratedUser.id ? couple.partner2Id : couple.partner1Id

    let partner: User | null = null
    if (partnerId) {
      const { data: partnerProfile } = await this.userRepository.findById(partnerId)
      partner = partnerProfile
    }

    return {
      data: {
        status: 'authenticated',
        user: hydratedUser,
        couple,
        partner,
      },
      error: null,
    }
  }

  async updateStatus(userId: UUID, message: string): Promise<Result<void>> {
    return this.userRepository.updateStatus(userId, message)
  }
}
