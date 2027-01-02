import { Result } from '@/domain/shared/types'

/** Waits for a request that always answers: whatever it throws becomes `failure`. */
export async function attempt<T>(
  request: () => Promise<Result<T>>,
  failure: string
): Promise<Result<T>> {
  try {
    return await request()
  } catch (error) {
    console.error(error)
    return { data: null, error: failure }
  }
}
