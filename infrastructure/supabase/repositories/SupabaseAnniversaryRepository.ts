import type { SupabaseClient } from '@supabase/supabase-js'
import { supabaseBrowser } from '../client'
import { change, query } from '../query'
import { Anniversary } from '@/domain/couple/entities/Anniversary'
import { IAnniversaryRepository } from '@/domain/couple/repositories/IAnniversaryRepository'
import { UUID, Result } from '@/domain/shared/types'

interface AnniversaryRow {
  id: string
  couple_id: string
  title: string
  anniversary_date: string
  is_recurring: boolean
}

function toEntity(row: AnniversaryRow): Anniversary {
  return {
    id: row.id,
    coupleId: row.couple_id,
    title: row.title,
    date: row.anniversary_date,
    isRecurring: row.is_recurring,
  }
}

export class SupabaseAnniversaryRepository implements IAnniversaryRepository {
  constructor(private readonly client: SupabaseClient = supabaseBrowser) {}

  async findByCoupleId(coupleId: UUID): Promise<Result<Anniversary[]>> {
    return query(
      () =>
        this.client
          .from('anniversaries')
          .select('*')
          .eq('couple_id', coupleId)
          .order('anniversary_date', { ascending: true }),
      (rows: AnniversaryRow[]) => rows.map(toEntity)
    )
  }

  async create(anniversary: Omit<Anniversary, 'id'>): Promise<Result<Anniversary>> {
    return query(
      () =>
        this.client
          .from('anniversaries')
          .insert({
            couple_id: anniversary.coupleId,
            title: anniversary.title,
            anniversary_date: anniversary.date,
            is_recurring: anniversary.isRecurring,
          })
          .select()
          .single(),
      toEntity
    )
  }

  async delete(id: UUID): Promise<Result<void>> {
    return change(
      () => this.client.from('anniversaries').delete().eq('id', id).select('id'),
      '이미 삭제된 기념일입니다.'
    )
  }
}
