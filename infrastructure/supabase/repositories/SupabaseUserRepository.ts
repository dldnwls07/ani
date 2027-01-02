import type { SupabaseClient } from '@supabase/supabase-js'
import { supabaseBrowser } from '../client'
import { change, query } from '../query'
import { isMapProvider, MapProvider, User } from '@/domain/user/entities/User'
import { stripEmojis } from '@/domain/shared/emoji'
import { IUserRepository } from '@/domain/user/repositories/IUserRepository'
import { Result, UUID } from '@/domain/shared/types'

interface ProfileRow {
  id: string
  nickname: string
  avatar_url: string | null
  couple_id: string | null
  status_message: string | null
  status_updated_at: string | null
  preferred_map?: string | null
  created_at: string
  updated_at?: string | null
}

function toEntity(row: ProfileRow, email = ''): User {
  return {
    id: row.id,
    email,
    nickname: row.nickname,
    avatarUrl: row.avatar_url ?? undefined,
    coupleId: row.couple_id ?? undefined,
    statusMessage: stripEmojis(row.status_message ?? '') || '온라인',
    statusUpdatedAt: row.status_updated_at ?? row.created_at,
    ...(isMapProvider(row.preferred_map) && { preferredMap: row.preferred_map }),
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? undefined,
  }
}

export class SupabaseUserRepository implements IUserRepository {
  constructor(private readonly client: SupabaseClient = supabaseBrowser) {}

  async findById(id: UUID): Promise<Result<User | null>> {
    return query(
      () => this.client.from('profiles').select('*').eq('id', id).maybeSingle(),
      (row: ProfileRow | null) => row && toEntity(row)
    )
  }

  async ensureProfile({
    id,
    email,
    nickname,
    preferredMap,
  }: {
    id: UUID
    email: string
    nickname: string
    preferredMap?: MapProvider
  }): Promise<Result<User>> {
    const existing = await this.findById(id)
    if (existing.error !== null) return existing
    if (existing.data) return { data: { ...existing.data, email }, error: null }

    const created = await query(
      () =>
        this.client
          .from('profiles')
          .insert({ id, nickname, ...(preferredMap && { preferred_map: preferredMap }) })
          .select()
          .single(),
      (row: ProfileRow) => toEntity(row, email)
    )
    if (created.error === null) return created

    // Another device or tab may have created it in the meantime.
    const { data: concurrent } = await this.findById(id)
    return concurrent ? { data: { ...concurrent, email }, error: null } : created
  }

  async updateNickname(id: UUID, nickname: string): Promise<Result<void>> {
    return this.update(id, { nickname }, '닉네임을 변경할 수 없습니다.')
  }

  async updateStatus(id: UUID, message: string): Promise<Result<void>> {
    return this.update(
      id,
      { status_message: stripEmojis(message) || '온라인', status_updated_at: new Date().toISOString() },
      '상태를 변경할 수 없습니다.'
    )
  }

  async updatePreferredMap(id: UUID, preferredMap: MapProvider): Promise<Result<void>> {
    return this.update(id, { preferred_map: preferredMap }, '지도 설정을 변경할 수 없습니다.')
  }

  private update(id: UUID, fields: Partial<ProfileRow>, denied: string): Promise<Result<void>> {
    const row = { ...fields, updated_at: new Date().toISOString() }
    return change(() => this.client.from('profiles').update(row).eq('id', id).select('id'), denied)
  }
}
