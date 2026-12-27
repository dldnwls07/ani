// ============================================================
// AuthUseCase - Authentication use cases (Pure Application layer)
// ============================================================
import {
  AuthSession,
  IAuthRepository,
  OAuthRedirectResult,
} from '@/domain/user/repositories/IAuthRepository'
import { User } from '@/domain/user/entities/User'
import { Result } from '@/domain/shared/types'

export class AuthUseCase {
  constructor(private readonly authRepository: IAuthRepository) {}

  async signIn(email: string, password: string): Promise<Result<User>> {
    return this.authRepository.signIn(email, password)
  }

  async signUp(email: string, password: string, nickname: string): Promise<Result<User>> {
    return this.authRepository.signUp(email, password, nickname)
  }

  async signOut(): Promise<Result<void>> {
    return this.authRepository.signOut()
  }

  async signInWithGoogle(): Promise<Result<OAuthRedirectResult>> {
    return this.authRepository.signInWithGoogle()
  }

  async exchangeCodeForSession(code: string): Promise<Result<void>> {
    return this.authRepository.exchangeCodeForSession(code)
  }

  async getSession(): Promise<Result<AuthSession>> {
    return this.authRepository.getSession()
  }
}
