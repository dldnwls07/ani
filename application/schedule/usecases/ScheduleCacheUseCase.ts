// ============================================================
// ScheduleCacheUseCase - In-memory LRU and persisted SWR cache for schedules
// ============================================================
import type { Schedule } from '@/domain/schedule/entities/Schedule'
import type { IDeviceStorage } from '@/domain/shared/ports/IDeviceStorage'

export interface CacheScope {
  readonly coupleId: string
  readonly userId: string
}

export interface CachedRange {
  readonly schedules: readonly Schedule[]
  readonly revision: number
}

interface PersistedEntry {
  readonly rangeKey: string
  readonly schedules: readonly Schedule[]
}

const MAX_MEMORY_ENTRIES = 12
const MAX_PERSISTED_ENTRIES = 6
const KEY_PREFIX = 'schedule-cache:v1:'

const scopePrefix = ({ coupleId, userId }: CacheScope) => `${coupleId}:${userId}:`
const memoryKey = (scope: CacheScope, rangeKey: string) => `${scopePrefix(scope)}${rangeKey}`
const storageKey = ({ coupleId, userId }: CacheScope) => `${KEY_PREFIX}${coupleId}:${userId}`

function isScheduleLike(value: unknown): value is Schedule {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Record<string, unknown>
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.startDatetime === 'string' &&
    typeof candidate.endDatetime === 'string'
  )
}

function parsePersistedEntries(raw: string | null): PersistedEntry[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (entry): entry is PersistedEntry =>
        Boolean(entry) &&
        typeof entry === 'object' &&
        typeof (entry as PersistedEntry).rangeKey === 'string' &&
        Array.isArray((entry as PersistedEntry).schedules) &&
        (entry as PersistedEntry).schedules.every(isScheduleLike)
    )
  } catch {
    return []
  }
}

export class ScheduleCacheUseCase {
  private readonly memory = new Map<string, CachedRange>()

  constructor(private readonly getStorage: () => IDeviceStorage) {}

  /** Pure lookup so React renders can read cached ranges without side effects. */
  getMemory(scope: CacheScope, rangeKey: string): CachedRange | null {
    return this.memory.get(memoryKey(scope, rangeKey)) ?? null
  }

  async loadPersisted(scope: CacheScope, rangeKey: string): Promise<readonly Schedule[] | null> {
    try {
      const raw = await this.getStorage().getItem(storageKey(scope))
      const entry = parsePersistedEntries(raw).find((item) => item.rangeKey === rangeKey)
      return entry ? entry.schedules : null
    } catch {
      return null
    }
  }

  save(scope: CacheScope, rangeKey: string, schedules: readonly Schedule[], revision: number): void {
    const key = memoryKey(scope, rangeKey)
    this.memory.delete(key)
    this.memory.set(key, { schedules, revision })
    while (this.memory.size > MAX_MEMORY_ENTRIES) {
      const oldest = this.memory.keys().next().value
      if (oldest === undefined) break
      this.memory.delete(oldest)
    }
    this.persistScope(scope)
  }

  async clear(scope?: CacheScope): Promise<void> {
    if (!scope) {
      this.memory.clear()
      return
    }
    const prefix = scopePrefix(scope)
    for (const key of [...this.memory.keys()]) {
      if (key.startsWith(prefix)) this.memory.delete(key)
    }
    try {
      await this.getStorage().setItem(storageKey(scope), '')
    } catch {
      // Best-effort cleanup during sign-out.
    }
  }

  private persistScope(scope: CacheScope): void {
    const prefix = scopePrefix(scope)
    const entries: PersistedEntry[] = []
    for (const [key, value] of this.memory.entries()) {
      if (key.startsWith(prefix)) {
        entries.push({ rangeKey: key.slice(prefix.length), schedules: value.schedules })
      }
    }
    const recent = entries.slice(-MAX_PERSISTED_ENTRIES)
    try {
      void Promise.resolve(this.getStorage().setItem(storageKey(scope), JSON.stringify(recent))).catch(
        () => {}
      )
    } catch {
      // Offline cache writes must never disrupt normal calendar usage.
    }
  }
}
