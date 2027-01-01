'use client'

import { motion, AnimatePresence } from 'framer-motion'
import { ChevronLeft, Plus, Heart, X, ExternalLink, Utensils, Coffee, Camera, Plane, AlertCircle, Loader2 } from 'lucide-react'
import { useWishlist } from '@/hooks/useWishlist'
import { WISH_CATEGORY_LABELS } from '@/hooks/wishCategories'
import { useAuthStore } from '@/hooks/useAuthStore'
import { WishCategory } from '@/domain/wishlist/entities/WishItem'
import { sanitizeExternalUrl } from '@/domain/shared/url'
import { BottomNav } from '@/components/BottomNav'
import Link from 'next/link'

export default function WishlistPage() {
  const { user } = useAuthStore()
  const { wishlist, isLoaded, error: pageError, retry, clearError, agreeingId, toggleAgree, form } = useWishlist()

  const getEmoji = (category: string) => {
    switch (category) {
      case 'RESTAURANT':
        return <Utensils className="w-4 h-4" />
      case 'CAFE':
        return <Coffee className="w-4 h-4" />
      case 'EXHIBITION':
        return <Camera className="w-4 h-4" />
      case 'TRIP':
        return <Plane className="w-4 h-4" />
      default:
        return <Heart className="w-4 h-4" />
    }
  }

  return (
    <div className="flex flex-col min-h-screen bg-gray-50/50">
      <header className="p-6 pt-10 flex justify-between items-center bg-white sticky top-0 z-50 shadow-sm border-b border-gray-100">
        <Link aria-label="뒤로" href="/dashboard" className="p-2 -ml-2 text-gray-400">
          <ChevronLeft className="w-6 h-6" />
        </Link>
        <h1 className="text-xl font-black text-gray-800 tracking-tight">위시리스트</h1>
        <button
          aria-label="위시 추가"
          onClick={form.open}
          className="w-10 h-10 bg-rose-500 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-rose-200"
        >
          <Plus className="w-6 h-6" />
        </button>
      </header>

      {pageError && (
        <div className="mx-6 mt-4 flex items-center justify-between gap-2 bg-red-50 border border-red-200 text-red-600 text-xs font-bold px-4 py-2.5 rounded-2xl">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{pageError}</span>
          </div>
          {!isLoaded && (
            <button onClick={retry} className="ml-auto underline whitespace-nowrap">
              다시 시도
            </button>
          )}
          <button aria-label="알림 닫기" onClick={() => clearError()} className="text-red-400 hover:text-red-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="p-6 pb-28 space-y-4">
        {wishlist.length > 0 ? (
          wishlist.map((wish) => {
            const safeUrl = sanitizeExternalUrl(wish.pioneerUrl)
            return (
              <motion.div
                key={wish.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white p-5 rounded-[2.5rem] border border-gray-100 shadow-sm flex flex-col space-y-4"
              >
                <div className="flex justify-between items-start">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 bg-rose-50 rounded-2xl flex items-center justify-center text-rose-500">
                      {getEmoji(wish.category)}
                    </div>
                    <div>
                      <h3 className="font-extrabold text-gray-800 tracking-tight">{wish.title}</h3>
                      <p className="text-[10px] font-bold text-gray-400 tracking-widest">{WISH_CATEGORY_LABELS[wish.category]}</p>
                    </div>
                  </div>
                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="링크 열기"
                      className="p-2 bg-gray-50 rounded-xl text-gray-400 group hover:text-rose-400 transition-colors"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>

                <div className="flex justify-between items-center pt-2">
                  <div className="flex -space-x-2" />
                  <button
                    onClick={() => void toggleAgree(wish)}
                    disabled={agreeingId === wish.id}
                    aria-busy={agreeingId === wish.id}
                    className={`px-4 py-2 rounded-2xl flex items-center space-x-2 transition-all ${
                      user && wish.agreedBy.includes(user.id)
                        ? 'bg-rose-500 text-white shadow-lg shadow-rose-200'
                        : 'bg-gray-50 text-gray-400'
                    }`}
                  >
                    {agreeingId === wish.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Heart
                        className={`w-4 h-4 ${
                          user && wish.agreedBy.includes(user.id) ? 'fill-white' : ''
                        }`}
                      />
                    )}
                    <span className="text-xs font-black">
                      {wish.agreedBy.length > 0 ? wish.agreedBy.length : '나도 가고싶어'}
                    </span>
                  </button>
                </div>
              </motion.div>
            )
          })
        ) : !isLoaded ? (
          !pageError && (
            <div className="py-20 flex items-center justify-center gap-2 text-sm font-bold text-gray-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              위시리스트를 불러오고 있어요
            </div>
          )
        ) : (
          <div className="py-20 flex flex-col items-center justify-center grayscale opacity-30 text-center">
            <Heart className="w-16 h-16 text-gray-300 mb-4" />
            <p className="font-bold text-gray-400">우리 여기 꼭 가보자!</p>
            <p className="text-[10px] text-gray-300 mt-1">플러스 버튼을 눌러 위시를 등록해 보세요.</p>
          </div>
        )}
      </div>

      <AnimatePresence>
        {form.isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/30 backdrop-blur-md z-[100]"
              onClick={() => form.close()}
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: '0%' }}
              exit={{ y: '100%' }}
              className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white rounded-t-[3.5rem] p-8 pb-12 z-[101] shadow-2xl"
            >
              <div className="w-12 h-1.5 bg-gray-100 rounded-full mx-auto mb-8" />
              <h2 className="text-2xl font-black text-gray-800 mb-6">가고 싶은 곳 등록</h2>

              {form.error && (
                <div className="mb-4 flex items-center gap-2 bg-red-50 border border-red-200 text-red-600 text-xs font-bold px-3 py-2.5 rounded-xl">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{form.error}</span>
                </div>
              )}

              <div className="space-y-6">
                <div>
                  <label className="text-[10px] font-black text-gray-300 tracking-widest uppercase ml-1">
                    장소명
                  </label>
                  <input
                    type="text"
                    value={form.title}
                    onChange={(e) => form.setTitle(e.target.value)}
                    placeholder="성수동 소바식당"
                    className="w-full mt-2 p-5 bg-gray-50 rounded-[2rem] border-none focus:ring-2 focus:ring-rose-200 font-bold"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black text-gray-300 tracking-widest uppercase ml-1">
                    카테고리
                  </label>
                  <div className="grid grid-cols-4 gap-2 mt-2">
                    {(['RESTAURANT', 'CAFE', 'EXHIBITION', 'TRIP'] as WishCategory[]).map((cat) => (
                      <button
                        key={cat}
                        onClick={() => form.setCategory(cat)}
                        className={`py-3 rounded-2xl text-[10px] font-black tracking-tight transition-all ${
                          form.category === cat
                            ? 'bg-rose-500 text-white shadow-lg'
                            : 'bg-gray-50 text-gray-400'
                        }`}
                      >
                        {WISH_CATEGORY_LABELS[cat]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-black text-gray-300 tracking-widest uppercase ml-1">
                    링크 (선택)
                  </label>
                  <input
                    type="url"
                    value={form.url}
                    onChange={(e) => form.setUrl(e.target.value)}
                    placeholder="https://로 시작하는 인스타그램이나 네이버 지도 링크"
                    className="w-full mt-2 p-5 bg-gray-50 rounded-[2rem] border-none focus:ring-2 focus:ring-rose-200 font-bold"
                  />
                </div>

                <button
                  onClick={() => void form.save()}
                  disabled={!form.title.trim() || form.saving}
                  aria-busy={form.saving}
                  className="w-full py-5 bg-rose-500 text-white font-black text-lg rounded-[2.5rem] shadow-xl shadow-rose-200 active:scale-95 transition-transform mt-4 disabled:opacity-50"
                >
                  {form.saving ? '저장 중...' : '기록하기'}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <BottomNav />
    </div>
  )
}
