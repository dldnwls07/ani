export const MIN_SIGNUP_PASSWORD_LENGTH = 8

export interface PasswordRuleResult {
  readonly id: 'length' | 'letter' | 'number'
  readonly label: string
  readonly met: boolean
}

export interface PasswordCheck {
  readonly rules: readonly PasswordRuleResult[]
  readonly hasSpace: boolean
  readonly isValid: boolean
}

/** Evaluates signup password requirements (8+ chars, letter, number, no spaces). */
export function evaluatePassword(password: string): PasswordCheck {
  const hasSpace = /\s/.test(password)
  const rules: PasswordRuleResult[] = [
    {
      id: 'length',
      label: `${MIN_SIGNUP_PASSWORD_LENGTH}자 이상`,
      met: password.length >= MIN_SIGNUP_PASSWORD_LENGTH,
    },
    { id: 'letter', label: '영문 포함', met: /[A-Za-z]/.test(password) },
    { id: 'number', label: '숫자 포함', met: /[0-9]/.test(password) },
  ]
  return {
    rules,
    hasSpace,
    isValid: !hasSpace && rules.every((rule) => rule.met),
  }
}
