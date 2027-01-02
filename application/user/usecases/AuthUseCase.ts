// ============================================================
// AuthUseCase - Authentication use cases (Pure Application layer)
// ============================================================
import {
  AuthSession,
  AuthStateChangeEvent,
  IAuthRepository,
  OAuthRedirectResult,
  ProviderIdToken,
  SocialProvider,
} from '@/domain/user/repositories/IAuthRepository'
import { MapProvider, User } from '@/domain/user/entities/User'
import { evaluatePassword } from '@/domain/user/utils/password'
import { Result } from '@/domain/shared/types'

export class AuthUseCase {
  constructor(private readonly authRepository: IAuthRepository) {}

  async signIn(email: string, password: string): Promise<Result<User>> {
    return this.authRepository.signIn(email, password)
  }

  async signUp(
    email: string,
    password: string,
    nickname: string,
    preferredMap?: MapProvider
  ): Promise<Result<User>> {
    const check = evaluatePassword(password)
    if (!check.isValid) {
      return {
        data: null,
        error: check.hasSpace
          ? '비밀번호에는 공백을 넣을 수 없습니다.'
          : '비밀번호는 영문과 숫자를 포함해 8자 이상이어야 합니다.',
      }
    }
    return this.authRepository.signUp(email, password, nickname, preferredMap)
  }

  async signOut(): Promise<Result<void>> {
    return this.authRepository.signOut()
  }

  async forgetSession(): Promise<Result<void>> {
    return this.authRepository.forgetSession()
  }

  async signInWithProvider(provider: SocialProvider): Promise<Result<OAuthRedirectResult>> {
    return this.authRepository.signInWithProvider(provider)
  }

  async signInWithIdToken(credential: ProviderIdToken): Promise<Result<void>> {
    return this.authRepository.signInWithIdToken(credential)
  }

  async exchangeCodeForSession(code: string): Promise<Result<void>> {
    return this.authRepository.exchangeCodeForSession(code)
  }

  async getSession(): Promise<Result<AuthSession | null>> {
    return this.authRepository.getSession()
  }

  onAuthStateChange(listener: (event: AuthStateChangeEvent) => void): () => void {
    return this.authRepository.onAuthStateChange(listener)
  }

  setAutoRefresh(enabled: boolean): void {
    this.authRepository.setAutoRefresh(enabled)
  }
}
