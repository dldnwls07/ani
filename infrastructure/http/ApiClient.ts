import { IApiClient } from '@/domain/shared/ports/IApiClient'
import { Result } from '@/domain/shared/types'
import { IAuthRepository } from '@/domain/user/repositories/IAuthRepository'
import { getRuntimeConfig } from '@/infrastructure/config/runtime'
import { withTimeout } from './withTimeout'

/** Longer than the server may work on a course, so its own answer wins. */
const TIMEOUT_MS = 90_000

const fail = (error: string) => ({ data: null, error })

export class ApiClient implements IApiClient {
  constructor(private readonly authRepository: Pick<IAuthRepository, 'getSession'>) {}

  async post<T extends object>(path: string, body: unknown): Promise<Result<T>> {
    const session = await this.authRepository.getSession()
    if (session.error !== null) return session
    if (!session.data) return fail('로그인이 필요합니다.')
    const { accessToken } = session.data

    try {
      return await withTimeout(TIMEOUT_MS, async (signal) => {
        const response = await fetch(`${getRuntimeConfig().apiBaseUrl}${path}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify(body),
          signal,
        })
        return this.read<T>(response)
      })
    } catch (error) {
      return fail(
        error instanceof Error && error.name === 'AbortError'
          ? '응답이 너무 늦어 요청을 멈췄습니다. 잠시 후 다시 시도해 주세요.'
          : '서버에 연결하지 못했습니다. 네트워크 상태를 확인해 주세요.'
      )
    }
  }

  private async read<T extends object>(response: Response): Promise<Result<T>> {
    const text = await response.text()
    let payload: unknown = null
    try {
      payload = JSON.parse(text)
    } catch {
      // A proxy in between can answer with a page of its own. Handled below like any other non-object.
    }
    const isObject = typeof payload === 'object' && payload !== null
    const { error, details } = (isObject ? payload : {}) as { error?: unknown; details?: unknown }
    if (error) return fail(details ? `${error} (${details})` : `${error}`)
    if (!response.ok) return fail(`서버 요청에 실패했습니다. (${response.status})`)
    if (!isObject) return fail('서버 응답을 읽지 못했습니다. 잠시 후 다시 시도해 주세요.')
    return { data: payload as T, error: null }
  }
}
