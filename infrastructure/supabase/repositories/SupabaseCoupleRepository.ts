import { supabaseBrowser } from '../client'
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

export class SupabaseCoupleRepository implements ICoupleRepository {
  private mapToEntity(row: CoupleRow): Couple {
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

  async findById(id: UUID): Promise<Result<Couple>> {
    const { data, error } = await supabaseBrowser
      .from('couples')
      .select('*')
      .eq('id', id)
      .single()

    if (error) return { data: null, error: error.message }
    return { data: this.mapToEntity(data as CoupleRow), error: null }
  }

  async findByInviteCode(code: string): Promise<Result<Couple>> {
    const { data, error } = await supabaseBrowser
      .from('couples')
      .select('*')
      .eq('invite_code', code)
      .single()

    if (error) return { data: null, error: error.message }
    return { data: this.mapToEntity(data as CoupleRow), error: null }
  }

  async create(couple: Omit<Couple, 'id' | 'createdAt'>): Promise<Result<Couple>> {
    const { data, error } = await supabaseBrowser
      .from('couples')
      .insert({
        invite_code: couple.inviteCode,
        partner_1_id: couple.partner1Id,
        connection_date: couple.connectionDate,
        theme_preference: couple.themePreference,
        is_active: couple.isActive,
      })
      .select()
      .single()

    if (error) return { data: null, error: error.message }
    return { data: this.mapToEntity(data as CoupleRow), error: null }
  }

  async matchPartner(inviteCode: string): Promise<Result<UUID>> {
    const { data, error } = await supabaseBrowser.rpc('match_couple', {
      p_invite_code: inviteCode,
    })

    if (error) return { data: null, error: error.message }
    return { data: data as UUID, error: null }
  }

  async updateTheme(id: UUID, theme: Couple['themePreference']): Promise<Result<void>> {
    const { error } = await supabaseBrowser
      .from('couples')
      .update({ theme_preference: theme })
      .eq('id', id)

    if (error) return { data: null, error: error.message }
    return { data: null, error: null }
  }
}
