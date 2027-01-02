import type { SupabaseClient } from '@supabase/supabase-js'
import { withAgreement } from '@/domain/wishlist/utils/agreement'
import { supabaseBrowser } from '../client'
import { query } from '../query'
import { NewWish, WishItem, WishCategory } from '@/domain/wishlist/entities/WishItem'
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

function toEntity(row: WishlistRow): WishItem {
  return {
    id: row.id,
    coupleId: row.couple_id,
    creatorId: row.creator_id,
    title: row.title,
    linkUrl: row.pioneer_url ?? undefined,
    category: (row.category as WishCategory | null) ?? 'ETC',
    agreedBy: row.agreed_by ?? [],
    createdAt: row.created_at,
  }
}

export class SupabaseWishlistRepository implements IWishlistRepository {
  constructor(private readonly client: SupabaseClient = supabaseBrowser) {}

  async findByCoupleId(coupleId: UUID): Promise<Result<WishItem[]>> {
    return query(
      () =>
        this.client
          .from('wishlists')
          .select('*')
          .eq('couple_id', coupleId)
          .order('created_at', { ascending: false }),
      (rows: WishlistRow[]) => rows.map(toEntity)
    )
  }

  async create(wish: NewWish): Promise<Result<WishItem>> {
    return query(
      () =>
        this.client
          .from('wishlists')
          .insert({
            couple_id: wish.coupleId,
            creator_id: wish.creatorId,
            title: wish.title,
            pioneer_url: wish.linkUrl,
            category: wish.category,
            agreed_by: [],
          })
          .select()
          .single(),
      toEntity
    )
  }

  async setAgreement(id: UUID, userId: UUID, agrees: boolean): Promise<Result<readonly UUID[]>> {
    for (let attempt = 0; attempt < MAX_AGREEMENT_ATTEMPTS; attempt += 1) {
      const current = await query(
        () => this.client.from('wishlists').select('agreed_by').eq('id', id).maybeSingle(),
        (row: Pick<WishlistRow, 'agreed_by'> | null) => row
      )
      if (current.error !== null) return current
      if (!current.data) return { data: null, error: '삭제된 장소입니다.' }

      const before = current.data.agreed_by
      const after = withAgreement(before ?? [], userId, agrees)
      const written = await this.replaceAgreement(id, before, after)
      if (written.error !== null) return written
      if (written.data) return { data: after, error: null }
    }
    return { data: null, error: '상대방이 동시에 변경했습니다. 다시 시도해 주세요.' }
  }

  /** Writes only if the partner has not changed the list since it was read. */
  private replaceAgreement(
    id: UUID,
    before: readonly UUID[] | null,
    after: readonly UUID[]
  ): Promise<Result<boolean>> {
    return query(
      () => {
        const update = this.client.from('wishlists').update({ agreed_by: after }).eq('id', id)
        const unchanged =
          before === null
            ? update.is('agreed_by', null)
            : update.eq('agreed_by', `{${before.join(',')}}`)
        return unchanged.select('id')
      },
      (rows: unknown[]) => rows.length > 0
    )
  }
}
