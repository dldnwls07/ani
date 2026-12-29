import { useEffect, useId, useRef } from 'react'
import { supabaseBrowser } from '@/infrastructure/supabase/client'

interface CoupleTableSyncOptions {
  table: 'schedules' | 'wishlists'
  coupleId: string | undefined
  /** Whether the list currently shows the row with this id. */
  hasRow: (id: string) => boolean
  onChange: () => void
}

/** Reports changes either partner makes to a table the couple shares. */
export function useCoupleTableSync({ table, coupleId, hasRow, onChange }: CoupleTableSyncOptions) {
  // Realtime rejects a second subscription on the same topic, so each mounted list needs its own.
  const listId = useId()
  const latest = useRef({ hasRow, onChange })
  useEffect(() => {
    latest.current = { hasRow, onChange }
  })

  useEffect(() => {
    if (!coupleId) return
    const channel = supabaseBrowser
      .channel(`${table}-sync-${coupleId}-${listId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: `couple_id=eq.${coupleId}` },
        () => latest.current.onChange()
      )
      // A deletion only carries the row id, so the couple filter above never matches one.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table }, ({ old }) => {
        if (typeof old.id === 'string' && latest.current.hasRow(old.id)) latest.current.onChange()
      })
      // Also runs after a reconnect: whatever changed while offline was not delivered.
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') latest.current.onChange()
      })

    return () => void supabaseBrowser.removeChannel(channel)
  }, [table, coupleId, listId])
}
