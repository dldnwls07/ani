import { IApiClient } from '@/domain/shared/ports/IApiClient'
import { Result } from '@/domain/shared/types'
import { IAuthRepository } from '@/domain/user/repositories/IAuthRepository'
import { getRuntimeConfig } from '@/infrastructure/config/runtime'

interface ApiErrorPayload {
  error?: string
  details?: string
}

export class ApiClient implements IApiClient {
  constructor(private readonly authRepository: IAuthRepository) {}

  async post<T>(path: string, body: unknown): Promise<Result<T>> {
    try {
      const { data: session, error: sessionError } = await this.authRepository.getSession()
      if (sessionError || !session) {
        return { data: null, error: '로그인이 필요합니다.' }
      }

      const response = await fetch(`${getRuntimeConfig().apiBaseUrl}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify(body),
      })

      const payload = (await response.json().catch(() => ({}))) as T & ApiErrorPayload
      if (payload.error) {
        return {
          data: null,
          error: payload.details ? `${payload.error} (${payload.details})` : payload.error,
        }
      }
      if (!response.ok) {
        return { data: null, error: `서버 요청에 실패했습니다. (${response.status})` }
      }
      return { data: payload, error: null }
    } catch {
      return { data: null, error: '서버에 연결하지 못했습니다. 네트워크 상태를 확인해 주세요.' }
    }
  }
}
