// ============================================================
// Shared Domain Types
// Common base types shared across all domains
// ============================================================

export type UUID = string

export interface BaseEntity {
  id: UUID
  createdAt: string
  updatedAt?: string
}

/** A half-open interval: `end` is not part of it. */
export interface DateRange {
  start: Date
  end: Date
}

export interface Result<T> {
  data: T | null
  error: string | null
}
