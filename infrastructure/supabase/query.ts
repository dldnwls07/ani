// ============================================================
// Runs a Supabase request and turns every failure into a message a person can read.
// ============================================================
import { Result } from '@/domain/shared/types'

interface SupabaseFailure {
  code?: string
  message?: string
}

const UNKNOWN = '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.'
const INVALID_INPUT = '입력한 내용을 다시 확인해 주세요.'
const SIGNED_OUT = '로그인이 만료되었습니다. 다시 로그인해 주세요.'

/** Postgres and PostgREST codes. */
const MESSAGES: Record<string, string> = {
  PGRST116: '찾을 수 없습니다. 이미 삭제되었을 수 있습니다.',
  PGRST301: SIGNED_OUT,
  PGRST303: SIGNED_OUT,
  '42501': '이 작업을 할 수 있는 권한이 없습니다.',
  '23505': '이미 등록된 내용입니다.',
  '22001': INVALID_INPUT,
  '22007': INVALID_INPUT,
  '22008': INVALID_INPUT,
  '22P02': INVALID_INPUT,
  '23502': INVALID_INPUT,
  '23514': INVALID_INPUT,
}

const RAISED_IN_A_FUNCTION = 'P0001'

export function toUserMessage({ code = '', message = '' }: SupabaseFailure): string {
  // Our own functions raise Korean texts for the person, and English ones for developers.
  if (code === RAISED_IN_A_FUNCTION && /[가-힣]/.test(message)) return message
  // postgrest-js reports a request that never got an answer as an error without a code.
  if (!code && /fetch|network|load failed/i.test(message)) {
    return '서버에 연결하지 못했습니다. 네트워크 상태를 확인해 주세요.'
  }
  return MESSAGES[code] ?? UNKNOWN
}

export function toFailure(error: unknown): { data: null; error: string } {
  const failure: SupabaseFailure = typeof error === 'object' && error !== null ? error : {}
  // The original never reaches the screen, so it is kept here for whoever looks into it.
  console.warn('[supabase]', failure.code ?? '', failure.message ?? error)
  return { data: null, error: toUserMessage(failure) }
}

/** `read` gets the rows of a request that succeeded. */
export async function query<Row, T>(
  request: () => PromiseLike<{ data: unknown; error: SupabaseFailure | null }>,
  read: (data: Row) => T
): Promise<Result<T>> {
  try {
    const { data, error } = await request()
    return error ? toFailure(error) : { data: read(data as Row), error: null }
  } catch (error) {
    return toFailure(error)
  }
}

/** For a change that RLS can turn into nothing: no affected row means it was not allowed. */
export async function change(
  request: () => PromiseLike<{ data: unknown; error: SupabaseFailure | null }>,
  nothingChanged: string
): Promise<Result<void>> {
  const { data: count, error } = await query(request, (rows: unknown[]) => rows.length)
  if (error !== null) return { data: null, error }
  return count > 0 ? { data: undefined, error: null } : { data: null, error: nothingChanged }
}
