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

/**
 * Exactly one side is set. Check `error !== null` first: an empty message is still a failure.
 * A lookup that may find nothing says so in its type (`Result<User | null>`).
 */
export type Result<T> =
  | { readonly data: T; readonly error: null }
  | { readonly data: null; readonly error: string }
