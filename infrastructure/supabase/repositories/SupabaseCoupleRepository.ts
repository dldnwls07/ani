import type { SupabaseClient } from '@supabase/supabase-js'
import { supabaseBrowser } from '../client'
import { change, query } from '../query'
import { Couple, ThemePreference } from '@/domain/couple/entities/Couple'
import { ICoupleRepository } from '@/domain/couple/repositories/ICoupleRepository'
import { UUID, Result } from '@/domain/shared/types'

interface CoupleRow {
  id: string
  invite_code: string
  partner_1_id: string | null
  partner_2_id: string | null
  connection_date: string | null
  theme_preference: ThemePreference | null
  is_active: boolean | null
  created_at: string
}

const DEFAULT_THEME: ThemePreference = {
  primary: '#FF6B6B',
  secondary: '#4ECDC4',
}

function toEntity(row: CoupleRow): Couple {
  return {
    id: row.id,
    inviteCode: row.invite_code,
    partner1Id: row.partner_1_id ?? undefined,
    partner2Id: row.partner_2_id ?? undefined,
    connectionDate: row.connection_date ?? undefined,
    themePreference: row.theme_preference ?? DEFAULT_THEME,
    isActive: row.is_active ?? true,
    createdAt: row.created_at,
  }
}

export class SupabaseCoupleRepository implements ICoupleRepository {
  constructor(private readonly client: SupabaseClient = supabaseBrowser) {}

  async findById(id: UUID): Promise<Result<Couple>> {
    return query(() => this.client.from('couples').select('*').eq('id', id).single(), toEntity)
  }

  async create(couple: Omit<Couple, 'id' | 'createdAt'>): Promise<Result<Couple>> {
    return query(
      () =>
        this.client
          .from('couples')
          .insert({
            invite_code: couple.inviteCode,
            partner_1_id: couple.partner1Id,
            connection_date: couple.connectionDate,
            theme_preference: couple.themePreference,
            is_active: couple.isActive,
          })
          .select()
          .single(),
      toEntity
    )
  }

  async findUnusedInvite(creatorId: UUID, since: Date): Promise<Result<Couple | null>> {
    return query(
      () =>
        this.client
          .from('couples')
          .select('*')
          .eq('partner_1_id', creatorId)
          .is('partner_2_id', null)
          .gte('created_at', since.toISOString())
          .maybeSingle(),
      (row: CoupleRow | null) => row && toEntity(row)
    )
  }

  async deleteUnusedInvites(creatorId: UUID): Promise<Result<void>> {
    return query(
      () => this.client.from('couples').delete().eq('partner_1_id', creatorId).is('partner_2_id', null),
      () => undefined
    )
  }

  async updateConnectionDate(id: UUID, connectionDate: string): Promise<Result<void>> {
    return change(
      () =>
        this.client
          .from('couples')
          .update({ connection_date: connectionDate })
          .eq('id', id)
          .select('id'),
      '커플 정보를 찾을 수 없습니다.'
    )
  }

  async matchPartner(inviteCode: string, connectionDate: string): Promise<Result<UUID>> {
    return query(
      () => this.client.rpc('match_couple', { p_invite_code: inviteCode, p_connection_date: connectionDate }),
      (coupleId: UUID) => coupleId
    )
  }
}
