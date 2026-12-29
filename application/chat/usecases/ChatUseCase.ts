// ============================================================
// ChatUseCase - Couple AI assistant use case (Pure Application layer)
// ============================================================
import { IApiClient } from '@/domain/shared/ports/IApiClient'
import { Result } from '@/domain/shared/types'

export class ChatUseCase {
  constructor(private readonly apiClient: IApiClient) {}

  async getAIResponse(message: string): Promise<Result<string>> {
    const { data, error } = await this.apiClient.post<{ data?: string }>('/api/chat', { message })
    if (error || typeof data?.data !== 'string') {
      return { data: null, error: error ?? 'AI 응답을 받지 못했습니다.' }
    }
    return { data: data.data, error: null }
  }
}
