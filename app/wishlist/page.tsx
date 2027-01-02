'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import {
  AlertCircle,
  Camera,
  ChevronLeft,
  Coffee,
  ExternalLink,
  Heart,
  Loader2,
  LucideIcon,
  Plane,
  Plus,
  Utensils,
  X,
} from 'lucide-react'
import { useWishlist } from '@/hooks/useWishlist'
import { WISH_CATEGORY_LABELS } from '@/hooks/wishCategories'
import { useAuthStore } from '@/hooks/useAuthStore'
import { WishCategory } from '@/domain/wishlist/entities/WishItem'
import { sanitizeExternalUrl } from '@/domain/shared/url'
import { BottomNav } from '@/components/BottomNav'
import { WishFormModal } from '@/components/WishFormModal'
import Link from 'next/link'

const CATEGORY_ICONS: Record<WishCategory, LucideIcon> = {
  RESTAURANT: Utensils,
  CAFE: Coffee,
  EXHIBITION: Camera,
  TRIP: Plane,
  ETC: Heart,
}

export default function WishlistPage() {
  const userId = useAuthStore((s) => s.user?.id)
  const { wishlist, isLoaded, error: pageError, retry, clearError, agreeingId, toggleAgree, showSaved } =
    useWishlist()
  const [isAdding, setIsAdding] = useState(false)

  return (
    <div className="flex flex-col min-h-screen bg-gray-50/50">
      <header className="p-6 pt-10 flex justify-between items-center bg-white sticky top-0 z-50 shadow-sm border-b border-gray-100">
        <Link aria-label="뒤로" href="/dashboard" className="p-2 -ml-2 text-gray-400">
          <ChevronLeft className="w-6 h-6" />
        </Link>
        <h1 className="text-xl font-black text-gray-800 tracking-tight">위시리스트</h1>
        <button
          aria-label="위시 추가"
          onClick={() => setIsAdding(true)}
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
          {retry && (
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
            const safeUrl = sanitizeExternalUrl(wish.linkUrl)
            const CategoryIcon = CATEGORY_ICONS[wish.category]
            const agreed = userId !== undefined && wish.agreedBy.includes(userId)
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
                      <CategoryIcon className="w-4 h-4" />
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
                      agreed
                        ? 'bg-rose-500 text-white shadow-lg shadow-rose-200'
                        : 'bg-gray-50 text-gray-400'
                    }`}
                  >
                    {agreeingId === wish.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Heart className={`w-4 h-4 ${agreed ? 'fill-white' : ''}`} />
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

      <WishFormModal
        isOpen={isAdding}
        onClose={() => setIsAdding(false)}
        onSaved={showSaved}
      />

      <BottomNav />
    </div>
  )
}
