import { supabaseBrowser } from '../client'
import { User } from '@/domain/user/entities/User'
import { IUserRepository } from '@/domain/user/repositories/IUserRepository'
import { Result, UUID } from '@/domain/shared/types'

interface ProfileRow {
  id: string
  nickname: string
  avatar_url: string | null
  couple_id: string | null
  status_message: string | null
  status_updated_at: string | null
  created_at: string
  updated_at?: string | null
}

export class SupabaseUserRepository implements IUserRepository {
  private mapToEntity(row: ProfileRow, email = ''): User {
    return {
      id: row.id,
      email,
      nickname: row.nickname,
      avatarUrl: row.avatar_url ?? undefined,
      coupleId: row.couple_id ?? undefined,
      statusMessage: row.status_message ?? '온라인',
      statusUpdatedAt: row.status_updated_at ?? row.created_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at ?? undefined,
    }
  }

  async findById(id: UUID): Promise<Result<User>> {
    const { data, error } = await supabaseBrowser
      .from('profiles')
      .select('*')
      .eq('id', id)
      .maybeSingle()

    if (error) return { data: null, error: error.message }
    if (!data) return { data: null, error: null }
    return { data: this.mapToEntity(data as ProfileRow), error: null }
  }

  async ensureProfile(input: {
    id: UUID
    email: string
    nickname: string
  }): Promise<Result<User>> {
    const existing = await this.findById(input.id)
    if (existing.error) return existing
    if (existing.data) {
      return { data: { ...existing.data, email: input.email || existing.data.email }, error: null }
    }

    const { data, error } = await supabaseBrowser
      .from('profiles')
      .insert({
        id: input.id,
        nickname: input.nickname,
      })
      .select()
      .single()

    if (error) {
      // Handle race where profile was created concurrently
      const retry = await this.findById(input.id)
      if (!retry.error && retry.data) {
        return { data: { ...retry.data, email: input.email || retry.data.email }, error: null }
      }
      return { data: null, error: error.message }
    }

    return { data: this.mapToEntity(data as ProfileRow, input.email), error: null }
  }

  async updateNickname(id: UUID, nickname: string): Promise<Result<void>> {
    const { data, error } = await supabaseBrowser
      .from('profiles')
      .update({ nickname, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('id')

    if (error) return { data: null, error: error.message }
    if (!data || data.length === 0) {
      return { data: null, error: '닉네임을 변경할 수 없습니다.' }
    }
    return { data: null, error: null }
  }

  async updateStatus(id: UUID, message: string): Promise<Result<void>> {
    const { data, error } = await supabaseBrowser
      .from('profiles')
      .update({
        status_message: message,
        status_updated_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('id')

    if (error) return { data: null, error: error.message }
    if (!data || data.length === 0) {
      return { data: null, error: '상태를 변경할 수 없습니다.' }
    }
    return { data: null, error: null }
  }
}
