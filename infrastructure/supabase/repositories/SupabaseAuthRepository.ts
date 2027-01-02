import type { SupabaseClient } from '@supabase/supabase-js'
import { removeStoredSession, supabaseBrowser } from '../client'
import { getRuntimeConfig } from '@/infrastructure/config/runtime'
import { withTimeout } from '@/infrastructure/http/withTimeout'
import { MapProvider, User } from '@/domain/user/entities/User'
import {
  AuthSession,
  AuthStateChangeEvent,
  IAuthRepository,
  OAuthRedirectResult,
  ProviderIdToken,
  SocialProvider,
} from '@/domain/user/repositories/IAuthRepository'
import { Result } from '@/domain/shared/types'

/** Supabase answers in English; these are the failures a person can act on. */
const AUTH_MESSAGES: Record<string, string> = {
  invalid_credentials: '이메일 또는 비밀번호가 올바르지 않습니다.',
  email_not_confirmed: '메일함에서 이메일 인증을 먼저 완료해 주세요.',
  user_already_exists: '이미 가입된 이메일입니다.',
  email_exists: '이미 가입된 이메일입니다.',
  email_address_invalid: '이메일 주소를 다시 확인해 주세요.',
  weak_password: '더 안전한 비밀번호를 입력해 주세요.',
  over_email_send_rate_limit: '요청이 많습니다. 잠시 후 다시 시도해 주세요.',
  over_request_rate_limit: '요청이 많습니다. 잠시 후 다시 시도해 주세요.',
  provider_disabled: '아직 사용할 수 없는 로그인 방식입니다. 다른 방법으로 로그인해 주세요.',
}

const SIGN_IN_FAILED = '로그인에 실패했습니다.'
const SIGN_UP_FAILED = '회원가입에 실패했습니다.'
const ACCOUNT_FAILED = '계정 정보를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.'
const SIGN_OUT_FAILED = '로그아웃하지 못했습니다. 잠시 후 다시 시도해 주세요.'
const FORGET_FAILED = '기기에 남은 로그인 정보를 지우지 못했습니다. 다시 시도해 주세요.'
const SOCIAL_SIGN_IN_FAILED = '로그인하지 못했습니다. 잠시 후 다시 시도해 주세요.'

const toAuthMessage = (error: { code?: string } | null, fallback: string): string =>
  AUTH_MESSAGES[error?.code ?? ''] ?? fallback

/** The client throws instead of answering when it is not configured or its storage fails. */
async function guard<T>(
  failure: string,
  request: () => Promise<Result<NoInfer<T>>>
): Promise<Result<T>> {
  try {
    return await request()
  } catch (error) {
    console.warn('[supabase auth]', error)
    return { data: null, error: failure }
  }
}

/**
 * The sign-in page of a provider that is switched off is a raw JSON error, so ask before opening it.
 * When the answer does not come, the page is opened as usual.
 */
async function isProviderOff(provider: SocialProvider): Promise<boolean> {
  const { supabaseUrl, supabaseAnonKey } = getRuntimeConfig()
  try {
    const settings = await withTimeout(3000, async (signal) => {
      const headers = { apikey: supabaseAnonKey ?? '' }
      const response = await fetch(`${supabaseUrl}/auth/v1/settings`, { headers, signal })
      return (await response.json()) as { external?: Partial<Record<SocialProvider, boolean>> }
    })
    return settings.external?.[provider] === false
  } catch {
    return false
  }
}

export class SupabaseAuthRepository implements IAuthRepository {
  /** Name from a native sign-in that the stored session does not contain yet. */
  private unsavedFullName?: string

  constructor(private readonly client: SupabaseClient = supabaseBrowser) {}

  async signIn(email: string, password: string): Promise<Result<User>> {
    return guard(SIGN_IN_FAILED, async () => {
      this.unsavedFullName = undefined
      const { data, error } = await this.client.auth.signInWithPassword({
        email,
        password,
      })
      if (error || !data.user) {
        return { data: null, error: toAuthMessage(error, SIGN_IN_FAILED) }
      }
      return {
        data: {
          id: data.user.id,
          email: data.user.email ?? email,
          nickname:
            typeof data.user.user_metadata?.nickname === 'string'
              ? data.user.user_metadata.nickname
              : '',
          statusMessage: '온라인',
          statusUpdatedAt: data.user.updated_at ?? data.user.created_at,
          createdAt: data.user.created_at,
        },
        error: null,
      }
    })
  }

  async signUp(
    email: string,
    password: string,
    nickname: string,
    preferredMap?: MapProvider
  ): Promise<Result<User>> {
    return guard(SIGN_UP_FAILED, async () => {
      this.unsavedFullName = undefined
      const { data, error } = await this.client.auth.signUp({
        email,
        password,
        options: {
          data: { nickname, ...(preferredMap && { preferred_map: preferredMap }) },
        },
      })
      if (error || !data.user) {
        return { data: null, error: toAuthMessage(error, SIGN_UP_FAILED) }
      }
      return {
        data: {
          id: data.user.id,
          email: data.user.email ?? email,
          nickname,
          ...(preferredMap && { preferredMap }),
          statusMessage: '온라인',
          statusUpdatedAt: data.user.updated_at ?? data.user.created_at,
          createdAt: data.user.created_at,
        },
        error: null,
      }
    })
  }

  async signOut(): Promise<Result<void>> {
    return guard(SIGN_OUT_FAILED, async () => {
      const { error } = await this.client.auth.signOut()
      if (error) return { data: null, error: SIGN_OUT_FAILED }
      this.unsavedFullName = undefined
      return { data: undefined, error: null }
    })
  }

  async forgetSession(): Promise<Result<void>> {
    const ended = await this.signOut()
    if (ended.error === null) return ended
    return guard(FORGET_FAILED, async () => {
      await removeStoredSession()
      this.unsavedFullName = undefined
      return { data: undefined, error: null }
    })
  }

  async signInWithProvider(
    provider: SocialProvider
  ): Promise<Result<OAuthRedirectResult>> {
    return guard(SOCIAL_SIGN_IN_FAILED, async () => {
      this.unsavedFullName = undefined
      if (await isProviderOff(provider)) {
        return { data: null, error: AUTH_MESSAGES.provider_disabled }
      }
      const redirectTo = getRuntimeConfig().oauthRedirectUrl
      const { data, error } = await this.client.auth.signInWithOAuth({
        provider,
        options: redirectTo ? { redirectTo } : undefined,
      })
      if (error) return { data: null, error: toAuthMessage(error, SOCIAL_SIGN_IN_FAILED) }
      return { data: { url: data?.url }, error: null }
    })
  }

  async signInWithIdToken({
    provider,
    token,
    nonce,
    fullName,
  }: ProviderIdToken): Promise<Result<void>> {
    return guard(SOCIAL_SIGN_IN_FAILED, async () => {
      // SIGNED_IN fires inside the call below and creates the profile right away,
      // so getSession() has to know the name before it is saved to the account.
      this.unsavedFullName = fullName
      const { error } = await this.client.auth.signInWithIdToken({ provider, token, nonce })
      if (error) {
        this.unsavedFullName = undefined
        return { data: null, error: toAuthMessage(error, SOCIAL_SIGN_IN_FAILED) }
      }
      if (fullName) {
        // The person is signed in either way; on failure the name stays available in memory.
        const saved = await this.client.auth.updateUser({ data: { full_name: fullName } })
        if (!saved.error) this.unsavedFullName = undefined
      }
      return { data: undefined, error: null }
    })
  }

  async exchangeCodeForSession(code: string): Promise<Result<void>> {
    return guard(SOCIAL_SIGN_IN_FAILED, async () => {
      this.unsavedFullName = undefined
      const { error } = await this.client.auth.exchangeCodeForSession(code)
      if (error) return { data: null, error: toAuthMessage(error, SOCIAL_SIGN_IN_FAILED) }
      return { data: undefined, error: null }
    })
  }

  async saveChosenNickname(nickname: string): Promise<Result<void>> {
    return guard(ACCOUNT_FAILED, async () => {
      const { error } = await this.client.auth.updateUser({ data: { nickname } })
      if (error) return { data: null, error: ACCOUNT_FAILED }
      return { data: undefined, error: null }
    })
  }

  async fetchUserMetadata(): Promise<Result<Record<string, unknown>>> {
    return guard(ACCOUNT_FAILED, async () => {
      const { data, error } = await this.client.auth.getUser()
      if (error) return { data: null, error: ACCOUNT_FAILED }
      return { data: data.user.user_metadata, error: null }
    })
  }

  async getSession(): Promise<Result<AuthSession | null>> {
    return guard(ACCOUNT_FAILED, async () => {
      const { data, error } = await this.client.auth.getSession()
      if (error) return { data: null, error: ACCOUNT_FAILED }
      if (!data.session) return { data: null, error: null }
      return {
        data: {
          accessToken: data.session.access_token,
          user: {
            id: data.session.user.id,
            email: data.session.user.email,
            userMetadata: this.unsavedFullName
              ? { ...data.session.user.user_metadata, full_name: this.unsavedFullName }
              : data.session.user.user_metadata,
          },
        },
        error: null,
      }
    })
  }

  onAuthStateChange(listener: (event: AuthStateChangeEvent) => void): () => void {
    const { data } = this.client.auth.onAuthStateChange((event) => {
      if (
        event === 'SIGNED_IN' ||
        event === 'SIGNED_OUT' ||
        event === 'TOKEN_REFRESHED' ||
        event === 'USER_UPDATED'
      ) {
        listener(event)
      } else {
        listener('OTHER')
      }
    })
    return () => {
      data.subscription.unsubscribe()
    }
  }

  setAutoRefresh(enabled: boolean): void {
    if (enabled) {
      void this.client.auth.startAutoRefresh()
    } else {
      void this.client.auth.stopAutoRefresh()
    }
  }
}
