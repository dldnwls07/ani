// ============================================================
// IAuthRepository - Auth repository interface (Domain layer)
// ============================================================
import { User } from '@/domain/user/entities/User'
import { Result, UUID } from '@/domain/shared/types'

export interface AuthSession {
  accessToken: string
  user: {
    id: UUID
    email?: string
    userMetadata?: Record<string, unknown>
  }
}

export interface OAuthRedirectResult {
  url?: string
}

export interface IAuthRepository {
  signIn(email: string, password: string): Promise<Result<User>>
  signUp(email: string, password: string, nickname: string): Promise<Result<User>>
  signOut(): Promise<Result<void>>
  signInWithGoogle(): Promise<Result<OAuthRedirectResult>>
  exchangeCodeForSession(code: string): Promise<Result<void>>
  getSession(): Promise<Result<AuthSession>>
}
