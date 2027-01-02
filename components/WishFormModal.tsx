'use client'

import { motion, AnimatePresence } from 'framer-motion'
import { AlertCircle } from 'lucide-react'
import { WishItem } from '@/domain/wishlist/entities/WishItem'
import { useWishForm } from '@/hooks/useWishForm'
import { WISH_CATEGORIES, WISH_CATEGORY_LABELS } from '@/hooks/wishCategories'

interface WishFormModalProps {
  isOpen: boolean
  onClose: () => void
  onSaved: (wish: WishItem) => void
}

export function WishFormModal({ isOpen, onClose, onSaved }: WishFormModalProps) {
  const form = useWishForm({
    onSaved: (wish) => {
      onSaved(wish)
      onClose()
    },
  })
  const close = () => {
    form.clearError()
    onClose()
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/30 backdrop-blur-md z-[100]"
            onClick={close}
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
                <div className="grid grid-cols-5 gap-2 mt-2">
                  {WISH_CATEGORIES.map((cat) => (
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
                disabled={!form.canSave}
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
  )
}
