import { withAgreement } from '@/domain/wishlist/utils/agreement'
import { supabaseBrowser } from '../client'
import { WishItem, WishCategory } from '@/domain/wishlist/entities/WishItem'
import { IWishlistRepository } from '@/domain/wishlist/repositories/IWishlistRepository'
import { UUID, Result } from '@/domain/shared/types'

interface WishlistRow {
  id: string
  couple_id: string
  creator_id: string
  title: string
  pioneer_url: string | null
  category: string | null
  agreed_by: string[] | null
  created_at: string
}

const MAX_AGREEMENT_ATTEMPTS = 3

export class SupabaseWishlistRepository implements IWishlistRepository {
  private mapToEntity(row: WishlistRow): WishItem {
    return {
      id: row.id,
      coupleId: row.couple_id,
      creatorId: row.creator_id,
      title: row.title,
      pioneerUrl: row.pioneer_url ?? undefined,
      category: (row.category as WishCategory | null) ?? 'ETC',
      agreedBy: row.agreed_by ?? [],
      createdAt: row.created_at,
    }
  }

  async findByCoupleId(coupleId: UUID): Promise<Result<WishItem[]>> {
    const { data, error } = await supabaseBrowser
      .from('wishlists')
      .select('*')
      .eq('couple_id', coupleId)
      .order('created_at', { ascending: false })

    if (error) return { data: null, error: error.message }
    return {
      data: ((data ?? []) as WishlistRow[]).map((row) => this.mapToEntity(row)),
      error: null,
    }
  }

  async create(wish: Omit<WishItem, 'id' | 'createdAt' | 'agreedBy'>): Promise<Result<WishItem>> {
    const { data, error } = await supabaseBrowser
      .from('wishlists')
      .insert({
        couple_id: wish.coupleId,
        creator_id: wish.creatorId,
        title: wish.title,
        pioneer_url: wish.pioneerUrl,
        category: wish.category,
        agreed_by: [],
      })
      .select()
      .single()

    if (error) return { data: null, error: error.message }
    return { data: this.mapToEntity(data as WishlistRow), error: null }
  }

  async setAgreement(id: UUID, userId: UUID, agrees: boolean): Promise<Result<UUID[]>> {
    for (let attempt = 0; attempt < MAX_AGREEMENT_ATTEMPTS; attempt += 1) {
      const current = await supabaseBrowser
        .from('wishlists')
        .select('agreed_by')
        .eq('id', id)
        .maybeSingle()
      if (current.error) return { data: null, error: current.error.message }
      if (!current.data) return { data: null, error: '삭제된 위시입니다.' }

      const before = current.data.agreed_by as UUID[] | null
      const after = withAgreement(before ?? [], userId, agrees)
      // Writes only if the partner has not changed the list since it was read.
      const update = supabaseBrowser.from('wishlists').update({ agreed_by: after }).eq('id', id)
      const { data, error } = await (
        before === null ? update.is('agreed_by', null) : update.eq('agreed_by', `{${before.join(',')}}`)
      ).select('id')
      if (error) return { data: null, error: error.message }
      if (data.length > 0) return { data: after, error: null }
    }
    return { data: null, error: '상대방이 동시에 변경했습니다. 다시 시도해 주세요.' }
  }

  async delete(id: UUID): Promise<Result<void>> {
    const { error } = await supabaseBrowser
      .from('wishlists')
      .delete()
      .eq('id', id)

    if (error) return { data: null, error: error.message }
    return { data: null, error: null }
  }
}
