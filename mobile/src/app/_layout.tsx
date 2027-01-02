import { useEffect } from 'react'
import { AppState } from 'react-native'
import { SplashScreen, Stack } from 'expo-router'
import { useFonts } from 'expo-font'
import { StatusBar } from 'expo-status-bar'
import { NotoSansKR_400Regular } from '@expo-google-fonts/noto-sans-kr/400Regular'
import { NotoSansKR_500Medium } from '@expo-google-fonts/noto-sans-kr/500Medium'
import { NotoSansKR_600SemiBold } from '@expo-google-fonts/noto-sans-kr/600SemiBold'
import { NotoSansKR_700Bold } from '@expo-google-fonts/noto-sans-kr/700Bold'
import { SplineSansMono_700Bold } from '@expo-google-fonts/spline-sans-mono/700Bold'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import { useScheduleRevision } from '@/hooks/useScheduleRevision'
import { setSessionAutoRefresh } from '@/hooks/useSessionActions'
import { useSessionHydration } from '@/hooks/useSessionHydration'
import { SessionErrorScreen } from '../features/SessionErrorScreen'
import { colors } from '../ui/theme'
import { Toast } from '../ui/Toast'

void SplashScreen.preventAutoHideAsync()

/** Timers and sockets stop in the background, so refresh both when the app returns. */
function useForegroundRefresh() {
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setSessionAutoRefresh(true)
        useScheduleRevision.getState().bump()
      } else {
        setSessionAutoRefresh(false)
      }
    })
    return () => subscription.remove()
  }, [])
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    NotoSansKR_400Regular,
    NotoSansKR_500Medium,
    NotoSansKR_600SemiBold,
    NotoSansKR_700Bold,
    SplineSansMono_700Bold,
  })
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const needsNickname = useAuthStore((s) => s.needsNickname)
  const sessionError = useAuthStore((s) => s.sessionError)
  const hasCouple = useCoupleStore((s) => s.couple !== null)
  const isOnboarded = isAuthenticated && !needsNickname
  const { retry, isRetrying } = useSessionHydration()
  useForegroundRefresh()

  const isReady = isInitialized && (fontsLoaded || fontError !== null)
  useEffect(() => {
    if (isReady) void SplashScreen.hideAsync()
  }, [isReady])

  if (!isReady) return null

  if (sessionError && !isAuthenticated) {
    return (
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <SessionErrorScreen
          message={sessionError}
          isRetrying={isRetrying}
          onRetry={() => void retry()}
        />
      </SafeAreaProvider>
    )
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'fade',
          contentStyle: { backgroundColor: colors.surface },
        }}
      >
        <Stack.Protected guard={isOnboarded && hasCouple}>
          <Stack.Screen name="(tabs)" />
        </Stack.Protected>
        <Stack.Protected guard={isAuthenticated && needsNickname}>
          <Stack.Screen name="nickname" />
        </Stack.Protected>
        <Stack.Protected guard={isOnboarded && !hasCouple}>
          <Stack.Screen name="connect" />
        </Stack.Protected>
        <Stack.Protected guard={!isAuthenticated}>
          <Stack.Screen name="login" />
        </Stack.Protected>
      </Stack>
      <Toast />
    </SafeAreaProvider>
  )
}
