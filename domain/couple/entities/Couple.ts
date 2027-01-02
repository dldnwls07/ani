// ============================================================
// Couple Domain Entity
// ============================================================
import { BaseEntity, UUID } from '@/domain/shared/types'

export interface ThemePreference {
  readonly primary: string   // e.g. "#FF6B6B"
  readonly secondary: string // e.g. "#4ECDC4"
}

export interface Couple extends BaseEntity {
  readonly inviteCode: string          // 6-character invite code (e.g. "A7X9Q2")
  readonly partner1Id?: UUID
  readonly partner2Id?: UUID
  readonly connectionDate?: string     // ISO date string
  readonly themePreference: ThemePreference
  readonly isActive: boolean
}

/** How long an invite can be used. `match_couple` in the database decides with the same number. */
export const INVITE_MINUTES = 5

// Value Object: Cryptographically secure invite code generation and validation
export class InviteCode {
  private static readonly CHARSET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  private static readonly LENGTH = 6

  static generate(): string {
    const maxByte = Math.floor(256 / this.CHARSET.length) * this.CHARSET.length
    const chars: string[] = []
    const buf = new Uint8Array(this.LENGTH * 2)

    while (chars.length < this.LENGTH) {
      crypto.getRandomValues(buf)
      for (let i = 0; i < buf.length && chars.length < this.LENGTH; i++) {
        if (buf[i] < maxByte) {
          chars.push(this.CHARSET[buf[i] % this.CHARSET.length])
        }
      }
    }

    return chars.join('')
  }

  static isValid(code: string): boolean {
    return /^[A-Z0-9]{6}$/.test(code)
  }
}
