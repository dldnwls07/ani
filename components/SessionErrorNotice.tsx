'use client'

import { useSignInAgain } from '@/hooks/useSessionActions'
import type { SessionFailure } from '@/hooks/useSessionSync'

/** Shown instead of a page while the saved session cannot be read. */
export function SessionErrorNotice({ failure }: { failure: SessionFailure }) {
  const { leaving, signInAgain } = useSignInAgain()
  const isBusy = failure.isRetrying || leaving

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-white p-10 text-center space-y-4">
      <p role="alert" className="text-sm font-bold text-red-500">
        {failure.message}
      </p>
      <button
        type="button"
        onClick={() => void failure.retry()}
        disabled={isBusy}
        aria-busy={failure.isRetrying}
        className="px-5 py-2.5 bg-rose-500 text-white text-xs font-bold rounded-xl disabled:opacity-50"
      >
        {failure.isRetrying ? '확인 중...' : '다시 시도'}
      </button>
      <button
        type="button"
        onClick={() => void signInAgain()}
        disabled={isBusy}
        aria-busy={leaving}
        className="px-5 py-2.5 text-gray-500 text-xs font-bold disabled:opacity-50"
      >
        다시 로그인하기
      </button>
    </div>
  )
}
