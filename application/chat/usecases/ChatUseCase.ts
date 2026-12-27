// ============================================================
// ChatUseCase - Couple AI assistant use case
// ============================================================
import { supabaseBrowser } from '@/infrastructure/supabase/client'
import { UUID, Result } from '@/domain/shared/types'

export class ChatUseCase {
  async getAIResponse(_coupleId: UUID, userMessage: string): Promise<Result<string>> {
    try {
      const { data: sessionData, error: sessionError } = await supabaseBrowser.auth.getSession()
      const accessToken = sessionData?.session?.access_token
      if (sessionError || !accessToken) {
        return { data: null, error: '로그인이 필요합니다.' }
      }

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ message: userMessage }),
      })

      const payload = (await response.json().catch(() => ({}))) as {
        data?: string
        error?: string
        details?: string
      }

      if (!response.ok || payload.error || typeof payload.data !== 'string') {
        const msg = payload.error
          ? payload.details
            ? `${payload.error} (${payload.details})`
            : payload.error
          : 'AI 응답을 받지 못했습니다.'
        return { data: null, error: msg }
      }

      return { data: payload.data, error: null }
    } catch {
      return { data: null, error: 'AI 연결에 실패했습니다.' }
    }
  }
}

export const chatUseCase = new ChatUseCase()
