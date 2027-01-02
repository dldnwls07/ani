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

  async signInWithProvider(provider: SocialProvider): Promise<Result<OAuthRedirectResult>> {
    return this.authRepository.signInWithProvider(provider)
  }

  async signInWithIdToken(credential: ProviderIdToken): Promise<Result<void>> {
    return this.authRepository.signInWithIdToken(credential)
  }

  async exchangeCodeForSession(code: string): Promise<Result<void>> {
    return this.authRepository.exchangeCodeForSession(code)
  }

  /** Exchanges the code of a web redirect, unless the client has done that by itself already. */
  async completeRedirect(code: string): Promise<Result<void>> {
    if (await this.hasSession()) return { data: undefined, error: null }
    const exchanged = await this.authRepository.exchangeCodeForSession(code)
    return exchanged.error !== null && (await this.hasSession())
      ? { data: undefined, error: null }
      : exchanged
  }

  private async hasSession(): Promise<boolean> {
    return (await this.authRepository.getSession()).data !== null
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
