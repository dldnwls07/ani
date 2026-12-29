import { supabaseBrowser } from '../client'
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

function mapToEntity(row: AnniversaryRow): Anniversary {
  return {
    id: row.id,
    coupleId: row.couple_id,
    title: row.title,
    date: row.anniversary_date,
    isRecurring: row.is_recurring,
  }
}

export class SupabaseAnniversaryRepository implements IAnniversaryRepository {
  async findByCoupleId(coupleId: UUID): Promise<Result<Anniversary[]>> {
    const { data, error } = await supabaseBrowser
      .from('anniversaries')
      .select('*')
      .eq('couple_id', coupleId)
      .order('anniversary_date', { ascending: true })

    if (error) return { data: null, error: error.message }
    return { data: ((data ?? []) as AnniversaryRow[]).map(mapToEntity), error: null }
  }

  async create(anniversary: Omit<Anniversary, 'id'>): Promise<Result<Anniversary>> {
    const { data, error } = await supabaseBrowser
      .from('anniversaries')
      .insert({
        couple_id: anniversary.coupleId,
        title: anniversary.title,
        anniversary_date: anniversary.date,
        is_recurring: anniversary.isRecurring,
      })
      .select()
      .single()

    if (error) return { data: null, error: error.message }
    return { data: mapToEntity(data as AnniversaryRow), error: null }
  }

  async delete(id: UUID): Promise<Result<void>> {
    const { data, error } = await supabaseBrowser
      .from('anniversaries')
      .delete()
      .eq('id', id)
      .select('id')

    if (error) return { data: null, error: error.message }
    if (!data || data.length === 0) {
      return { data: null, error: '이미 삭제된 기념일입니다.' }
    }
    return { data: null, error: null }
  }
}
