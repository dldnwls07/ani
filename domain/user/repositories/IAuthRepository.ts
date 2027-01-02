// ============================================================
// IAuthRepository - Auth repository interface (Domain layer)
// ============================================================
import { MapProvider, User } from '@/domain/user/entities/User'
import { Result, UUID } from '@/domain/shared/types'

export interface AuthSession {
  readonly accessToken: string
  readonly user: {
    readonly id: UUID
    readonly email?: string
    readonly userMetadata?: Record<string, unknown>
  }
}

export type SocialProvider = 'kakao' | 'google' | 'apple'

export type AuthStateChangeEvent =
  | 'SIGNED_IN'
  | 'SIGNED_OUT'
  | 'TOKEN_REFRESHED'
  | 'USER_UPDATED'
  | 'OTHER'

/** What a native provider dialog returns, as opposed to the browser redirect. */
export interface ProviderIdToken {
  readonly provider: SocialProvider
  readonly token: string
  /** Unhashed value; the token carries its SHA-256. */
  readonly nonce: string
  /** Apple sends the name on the first authorization only, and never inside the token. */
  readonly fullName?: string
}

export interface OAuthRedirectResult {
  readonly url?: string
}

export interface IAuthRepository {
  signIn(email: string, password: string): Promise<Result<User>>
  signUp(
    email: string,
    password: string,
    nickname: string,
    preferredMap?: MapProvider
  ): Promise<Result<User>>
  /** Fails when the server cannot be reached, and the session stays. */
  signOut(): Promise<Result<void>>
  /** Removes the session from this device even when the server cannot be told. */
  forgetSession(): Promise<Result<void>>
  signInWithProvider(provider: SocialProvider): Promise<Result<OAuthRedirectResult>>
  signInWithIdToken(credential: ProviderIdToken): Promise<Result<void>>
  exchangeCodeForSession(code: string): Promise<Result<void>>
  /** Records on the account that the person picked this name; provider names never set it. */
  saveChosenNickname(nickname: string): Promise<Result<void>>
  /** Account metadata from the server; the stored session misses changes made on other devices. */
  fetchUserMetadata(): Promise<Result<Record<string, unknown>>>
  /** Null when nobody is signed in. */
  getSession(): Promise<Result<AuthSession | null>>
  onAuthStateChange(listener: (event: AuthStateChangeEvent) => void): () => void
  setAutoRefresh(enabled: boolean): void
}
