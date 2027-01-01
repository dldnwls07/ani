'use client'

import { FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { MAX_NICKNAME_LENGTH } from '@/domain/user/entities/User'
import { useNicknameSetup } from '@/hooks/useNicknameSetup'
import { useSignOut } from '@/hooks/useSessionActions'

export default function NicknamePage() {
  const { nickname, setNickname, canSubmit, saving, error, submit } = useNicknameSetup()
  const { signingOut, error: signOutError, signOut } = useSignOut()
  const message = error ?? signOutError

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    void submit()
  }

  return (
    <div className="min-h-screen bg-white flex items-center justify-center p-5">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-800">닉네임 정하기</h1>
          <p className="text-sm text-gray-500 mt-1">상대방에게 이 이름으로 보여요</p>
        </div>

        <div>
          <label htmlFor="nickname" className="text-sm font-medium text-gray-600 mb-2 block">
            닉네임
          </label>
          <input
            id="nickname"
            type="text"
            autoComplete="nickname"
            autoFocus
            required
            maxLength={MAX_NICKNAME_LENGTH}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-base text-gray-800 focus:outline-none focus:ring-2 focus:ring-rose-300"
          />
        </div>

        {message && (
          <p role="alert" className="text-sm text-red-500">
            {message}
          </p>
        )}

        <div className="space-y-2">
          <button
            type="submit"
            disabled={!canSubmit}
            aria-busy={saving}
            className="w-full py-3 bg-rose-500 text-white font-semibold rounded-xl flex items-center justify-center disabled:opacity-40 hover:bg-rose-600 transition-colors"
          >
            {saving ? <Loader2 aria-label="저장 중" className="w-5 h-5 animate-spin" /> : '계속하기'}
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            disabled={signingOut}
            aria-busy={signingOut}
            className="w-full py-3 flex justify-center text-sm text-gray-500 hover:text-gray-700 transition-colors"
          >
            {signingOut ? (
              <Loader2 aria-label="로그아웃 중" className="w-5 h-5 animate-spin" />
            ) : (
              '로그아웃'
            )}
          </button>
        </div>
      </form>
    </div>
  )
}
