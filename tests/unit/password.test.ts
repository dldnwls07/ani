import { describe, expect, it } from 'vitest'
import { evaluatePassword } from '@/domain/user/utils/password'

describe('evaluatePassword', () => {
  it('flags missing length, letter, and number on an empty password', () => {
    const check = evaluatePassword('')
    expect(check.isValid).toBe(false)
    expect(check.hasSpace).toBe(false)
    expect(check.rules.map((r) => [r.id, r.met])).toEqual([
      ['length', false],
      ['letter', false],
      ['number', false],
    ])
  })

  it('rejects numeric-only, too-short, and whitespace-containing passwords', () => {
    expect(evaluatePassword('12345678').isValid).toBe(false)
    expect(evaluatePassword('abcdef1').isValid).toBe(false)
    expect(evaluatePassword('secret 123').hasSpace).toBe(true)
    expect(evaluatePassword('secret 123').isValid).toBe(false)
  })

  it('accepts an 8+ character password with a letter, a number, and no spaces', () => {
    const check = evaluatePassword('secret123')
    expect(check.isValid).toBe(true)
    expect(check.hasSpace).toBe(false)
    expect(check.rules.every((r) => r.met)).toBe(true)
  })
})
