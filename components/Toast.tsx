'use client'

import { useEffect } from 'react'
import { Check } from 'lucide-react'
import { TOAST_DURATION_MS, useToast } from '@/hooks/useToast'

/** Short confirmation above the bottom menu. Mounted once, in the client layout. */
export function Toast() {
  const { toast, hide } = useToast()

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(hide, TOAST_DURATION_MS)
    return () => clearTimeout(timer)
  }, [toast, hide])

  return (
    // The live region has to exist before its text does, or the text is not read out.
    <div
      role="status"
      className="fixed bottom-28 inset-x-5 max-w-md mx-auto z-[300] flex justify-center pointer-events-none"
    >
      {toast && (
        <p className="flex items-center gap-2 bg-gray-800 text-white text-sm font-bold px-4 py-3 rounded-2xl shadow-lg">
          <Check className="w-4 h-4 shrink-0" />
          {toast.message}
        </p>
      )}
    </div>
  )
}
