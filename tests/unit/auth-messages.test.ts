import { afterEach, expect, it, vi } from 'vitest'
import { configureRuntime } from '@/infrastructure/config/runtime'
import { SupabaseAuthRepository } from '@/infrastructure/supabase/repositories/SupabaseAuthRepository'

afterEach(() => vi.unstubAllGlobals())

it.each([
  ['invalid_credentials', '이메일 또는 비밀번호가 올바르지 않습니다.'],
  ['something_new', '로그인에 실패했습니다.'],
])('shows a Korean message for the Supabase error %s', async (errorCode, message) => {
  configureRuntime({ supabaseUrl: 'http://localhost:1', supabaseAnonKey: 'test' })
  vi.stubGlobal('fetch', async () =>
    Response.json({ code: 400, error_code: errorCode, msg: 'English text' }, { status: 400 })
  )
  const { error } = await new SupabaseAuthRepository().signIn('a@example.com', 'wrong-password')
  expect(error).toBe(message)
})
