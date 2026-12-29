import { useRef, useState } from 'react'
import { chatUseCase } from '@/infrastructure/di/usecases'
import { useAuthStore } from './useAuthStore'

export interface ChatBubble {
  id: string
  /** NULL marks an AI message, as in the messages table. */
  senderId: string | null
  content: string
  isError?: boolean
}

export const MAX_CHAT_MESSAGE_LENGTH = 1000

export function useAssistantChat(welcomeMessage: string) {
  const user = useAuthStore((s) => s.user)
  const [messages, setMessages] = useState<ChatBubble[]>([
    { id: 'welcome', senderId: null, content: welcomeMessage },
  ])
  const [input, setInput] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const nextIdRef = useRef(0)

  const append = (bubble: Omit<ChatBubble, 'id'>) => {
    const id = `message-${nextIdRef.current++}`
    setMessages((prev) => [...prev, { id, ...bubble }])
  }

  const send = async (text: string = input) => {
    const message = text.trim()
    if (!message || !user || isTyping) return

    setInput('')
    append({ senderId: user.id, content: message })
    setIsTyping(true)
    try {
      const { data, error } = await chatUseCase.getAIResponse(message)
      append(
        data
          ? { senderId: null, content: data }
          : { senderId: null, content: error || 'AI 응답을 불러오지 못했습니다.', isError: true }
      )
    } finally {
      setIsTyping(false)
    }
  }

  return { messages, input, setInput, isTyping, send }
}
