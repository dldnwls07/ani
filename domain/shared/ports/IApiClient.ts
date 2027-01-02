// ============================================================
// IApiClient - Port for the app's own authenticated HTTP API
// ============================================================
import { Result } from '@/domain/shared/types'

export interface IApiClient {
  /** Resolves with the raw JSON payload, or with an error message the user can read. */
  post<T extends object>(path: string, body: unknown): Promise<Result<T>>
}
