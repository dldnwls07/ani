import { useCallback, useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import { useFocusEffect } from 'expo-router'

/**
 * Runs when somebody comes back to the screen: from another tab, or from another app.
 * Not on the first visit, where the screen loads its data anyway.
 */
export function useScreenReturn(onReturn: () => void): void {
  const latest = useRef(onReturn)
  useEffect(() => {
    latest.current = onReturn
  })

  const hasVisited = useRef(false)
  useFocusEffect(
    useCallback(() => {
      if (hasVisited.current) latest.current()
      hasVisited.current = true
    }, [])
  )

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') latest.current()
    })
    return () => subscription.remove()
  }, [])
}
