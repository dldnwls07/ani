import { useEffect, useId, useRef } from 'react'
import { CoupleSyncTable } from '@/domain/shared/ports/IRealtimeClient'
import { realtimeClient } from '@/infrastructure/di/usecases'

interface CoupleTableSyncOptions {
  table: CoupleSyncTable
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
    return realtimeClient.subscribeToCoupleTable({
      table,
      coupleId,
      channelKey: listId,
      onUpsert: () => latest.current.onChange(),
      onDelete: (id) => {
        if (latest.current.hasRow(id)) latest.current.onChange()
      },
      onSubscribed: () => latest.current.onChange(),
    })
  }, [table, coupleId, listId])
}
