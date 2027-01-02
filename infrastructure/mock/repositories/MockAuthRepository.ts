import { MapProvider, User } from '@/domain/user/entities/User'
import {
  AuthSession,
  AuthStateChangeEvent,
  IAuthRepository,
  OAuthRedirectResult,
  ProviderIdToken,
  SocialProvider,
} from '@/domain/user/repositories/IAuthRepository'
import { Result, UUID } from '@/domain/shared/types'

export class MockAuthRepository implements IAuthRepository {
  private currentUser: User | null = null

  async signIn(email: string, password: string): Promise<Result<User>> {
    if (password === 'error') return { data: null, error: '비밀번호가 틀렸습니다.' }

    const now = new Date().toISOString()
    this.currentUser = {
      id: '00000000-0000-0000-0000-000000000001' as UUID,
      email,
      nickname: 'MockUser',
      statusMessage: '온라인',
      statusUpdatedAt: now,
      createdAt: now,
    }

    return { data: this.currentUser, error: null }
  }

  async signUp(
    email: string,
    _password: string,
    nickname: string,
    preferredMap?: MapProvider
  ): Promise<Result<User>> {
    const now = new Date().toISOString()
    this.currentUser = {
      id: '00000000-0000-0000-0000-000000000001' as UUID,
      email,
      nickname,
      ...(preferredMap && { preferredMap }),
      statusMessage: '온라인',
      statusUpdatedAt: now,
      createdAt: now,
    }

    return { data: this.currentUser, error: null }
  }

  async forgetSession(): Promise<Result<void>> {
    return this.signOut()
  }

  async signOut(): Promise<Result<void>> {
    this.currentUser = null
    return { data: undefined, error: null }
  }

  async signInWithProvider(_provider: SocialProvider): Promise<Result<OAuthRedirectResult>> {
    return { data: { url: '/auth/callback' }, error: null }
  }

  async signInWithIdToken(_credential: ProviderIdToken): Promise<Result<void>> {
    return { data: undefined, error: null }
  }

  async exchangeCodeForSession(_code: string): Promise<Result<void>> {
    return { data: undefined, error: null }
  }

  async saveChosenNickname(nickname: string): Promise<Result<void>> {
    if (this.currentUser) this.currentUser = { ...this.currentUser, nickname }
    return { data: undefined, error: null }
  }

  async fetchUserMetadata(): Promise<Result<Record<string, unknown>>> {
    return { data: { nickname: this.currentUser?.nickname }, error: null }
  }

  async getSession(): Promise<Result<AuthSession | null>> {
    if (!this.currentUser) return { data: null, error: null }
    return {
      data: {
        accessToken: 'mock-token',
        user: {
          id: this.currentUser.id,
          email: this.currentUser.email,
          userMetadata: { nickname: this.currentUser.nickname },
        },
      },
      error: null,
    }
  }

  onAuthStateChange(_listener: (event: AuthStateChangeEvent) => void): () => void {
    return () => {}
  }

  setAutoRefresh(_enabled: boolean): void {}
}
