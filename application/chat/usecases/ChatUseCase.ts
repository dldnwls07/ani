// ============================================================
// ChatUseCase - Couple AI assistant (couple_calendar) use case
// ============================================================
import { supabaseBrowser } from '@/infrastructure/supabase/client'
import { UUID, Result } from '@/domain/shared/types'
import { Message } from '@/domain/chat/entities/Message'

export class ChatUseCase {
  async sendMessage(
    coupleId: UUID,
    senderId: UUID | null,
    content: string
  ): Promise<Result<Message>> {
    const { data, error } = await supabaseBrowser
      .from('messages')
      .insert({
        couple_id: coupleId,
        sender_id: senderId,
        content,
        message_type: 'TEXT',
      })
      .select()
      .single()

    if (error) return { data: null, error: error.message }
    return { data: data as Message, error: null }
  }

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

  subscribeMessages(coupleId: UUID, callback: (msg: Message) => void) {
    return supabaseBrowser
      .channel(`chat-messages-${coupleId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `couple_id=eq.${coupleId}`,
        },
        (payload) => callback(payload.new as Message)
      )
      .subscribe()
  }
}

export const chatUseCase = new ChatUseCase()
