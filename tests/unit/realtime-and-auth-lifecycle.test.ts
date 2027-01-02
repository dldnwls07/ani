import { beforeEach, describe, expect, it, vi } from 'vitest'

type PostgresChangeHandler = (payload: { new?: Record<string, unknown>; old: Record<string, unknown> }) => void
type SubscribeStatusHandler = (status: string) => void
type AuthEventHandler = (event: string) => void

const mockState = vi.hoisted(() => {
  const channelHandlers: Array<{ filter: Record<string, unknown>; handler: PostgresChangeHandler }> = []
  let subscribeHandler: SubscribeStatusHandler | undefined
  let authHandler: AuthEventHandler | undefined

  const unsubscribe = vi.fn()
  const subscribe = vi.fn((cb?: SubscribeStatusHandler) => {
    subscribeHandler = cb
    return channel
  })
  const on = vi.fn((_type: string, filter: Record<string, unknown>, handler: PostgresChangeHandler) => {
    channelHandlers.push({ filter, handler })
    return channel
  })
  const channel = { on, subscribe }

  return {
    channel,
    channelHandlers,
    getSubscribeHandler: () => subscribeHandler,
    getAuthHandler: () => authHandler,
    reset() {
      channelHandlers.length = 0
      subscribeHandler = undefined
      authHandler = undefined
      vi.clearAllMocks()
    },
    supabaseBrowser: {
      channel: vi.fn(() => channel),
      removeChannel: vi.fn(),
      auth: {
        onAuthStateChange: vi.fn((cb: AuthEventHandler) => {
          authHandler = cb
          return { data: { subscription: { unsubscribe } } }
        }),
        startAutoRefresh: vi.fn(),
        stopAutoRefresh: vi.fn(),
      },
    },
    unsubscribe,
  }
})

vi.mock('@/infrastructure/supabase/client', () => ({
  supabaseBrowser: mockState.supabaseBrowser,
}))

import { AuthUseCase } from '@/application/user/usecases/AuthUseCase'
import { AuthStateChangeEvent } from '@/domain/user/repositories/IAuthRepository'
import { SupabaseRealtimeClient } from '@/infrastructure/supabase/SupabaseRealtimeClient'
import { SupabaseAuthRepository } from '@/infrastructure/supabase/repositories/SupabaseAuthRepository'

describe('SupabaseRealtimeClient', () => {
  beforeEach(() => {
    mockState.reset()
  })

  it('subscribes to partner profile updates and preserves avatarUrl key presence', () => {
    const client = new SupabaseRealtimeClient()
    const onUpdate = vi.fn()

    const cleanup = client.subscribeToPartnerProfile({
      coupleId: 'couple-1',
      partnerId: 'partner-2',
      channelKey: 'screen-a',
      onUpdate,
    })

    expect(mockState.supabaseBrowser.channel).toHaveBeenCalledWith('couple-realtime-couple-1-screen-a')
    expect(mockState.channelHandlers[0].filter).toEqual({
      event: 'UPDATE',
      schema: 'public',
      table: 'profiles',
      filter: 'id=eq.partner-2',
    })
    expect(mockState.channel.subscribe).toHaveBeenCalledTimes(1)

    mockState.channelHandlers[0].handler({
      new: {
        status_message: 'Coffee break',
        status_updated_at: '2027-01-01T00:00:00.000Z',
        nickname: 'Alex',
        avatar_url: null,
      },
      old: {},
    })
    const clearedUpdate = onUpdate.mock.calls[0][0]
    expect(clearedUpdate).toEqual({
      statusMessage: 'Coffee break',
      statusUpdatedAt: '2027-01-01T00:00:00.000Z',
      nickname: 'Alex',
      avatarUrl: null,
    })
    expect('avatarUrl' in clearedUpdate).toBe(true)

    mockState.channelHandlers[0].handler({
      new: {
        status_message: 'Reading',
      },
      old: {},
    })
    const partialUpdate = onUpdate.mock.calls[1][0]
    expect(partialUpdate).toEqual({ statusMessage: 'Reading' })
    expect('avatarUrl' in partialUpdate).toBe(false)

    cleanup()
    expect(mockState.supabaseBrowser.removeChannel).toHaveBeenCalledWith(mockState.channel)
  })

  it('subscribes to couple table changes, string-id deletes, and SUBSCRIBED events', () => {
    const client = new SupabaseRealtimeClient()
    const onUpsert = vi.fn()
    const onDelete = vi.fn()
    const onSubscribed = vi.fn()

    const cleanup = client.subscribeToCoupleTable({
      table: 'schedules',
      coupleId: 'couple-1',
      channelKey: 'list-a',
      onUpsert,
      onDelete,
      onSubscribed,
    })

    expect(mockState.supabaseBrowser.channel).toHaveBeenCalledWith('schedules-sync-couple-1-list-a')
    expect(mockState.channelHandlers[0].filter).toEqual({
      event: '*',
      schema: 'public',
      table: 'schedules',
      filter: 'couple_id=eq.couple-1',
    })
    expect(mockState.channelHandlers[1].filter).toEqual({
      event: 'DELETE',
      schema: 'public',
      table: 'schedules',
    })

    mockState.channelHandlers[0].handler({ old: {} })
    expect(onUpsert).toHaveBeenCalledTimes(1)

    mockState.channelHandlers[1].handler({ old: { id: 'sched-1' } })
    mockState.channelHandlers[1].handler({ old: { id: 123 } })
    mockState.channelHandlers[1].handler({ old: {} })
    expect(onDelete).toHaveBeenCalledTimes(1)
    expect(onDelete).toHaveBeenCalledWith('sched-1')

    mockState.getSubscribeHandler()?.('CHANNEL_ERROR')
    expect(onSubscribed).not.toHaveBeenCalled()
    mockState.getSubscribeHandler()?.('SUBSCRIBED')
    expect(onSubscribed).toHaveBeenCalledTimes(1)

    cleanup()
    expect(mockState.supabaseBrowser.removeChannel).toHaveBeenCalledWith(mockState.channel)
  })
})

describe('AuthUseCase lifecycle methods with SupabaseAuthRepository', () => {
  beforeEach(() => {
    mockState.reset()
  })

  it('maps auth state events, forwards known events, and unsubscribes cleanly', () => {
    const useCase = new AuthUseCase(new SupabaseAuthRepository())
    const received: AuthStateChangeEvent[] = []

    const unsubscribe = useCase.onAuthStateChange((event) => {
      received.push(event)
    })

    const handler = mockState.getAuthHandler()
    handler?.('SIGNED_IN')
    handler?.('SIGNED_OUT')
    handler?.('TOKEN_REFRESHED')
    handler?.('USER_UPDATED')
    handler?.('INITIAL_SESSION')

    expect(received).toEqual([
      'SIGNED_IN',
      'SIGNED_OUT',
      'TOKEN_REFRESHED',
      'USER_UPDATED',
      'OTHER',
    ])

    unsubscribe()
    expect(mockState.unsubscribe).toHaveBeenCalledTimes(1)
  })

  it('toggles Supabase auth auto-refresh based on enabled flag', () => {
    const useCase = new AuthUseCase(new SupabaseAuthRepository())

    useCase.setAutoRefresh(true)
    expect(mockState.supabaseBrowser.auth.startAutoRefresh).toHaveBeenCalledTimes(1)
    expect(mockState.supabaseBrowser.auth.stopAutoRefresh).not.toHaveBeenCalled()

    useCase.setAutoRefresh(false)
    expect(mockState.supabaseBrowser.auth.stopAutoRefresh).toHaveBeenCalledTimes(1)
  })
})
