import { Tabs, useRouter } from 'expo-router'
import { useRealtimeSync } from '@/hooks/useRealtimeSync'
import { DateCourseSheet } from '../../features/DateCourseSheet'
import { PlannerBanner } from '../../features/PlannerBanner'
import { TabBar } from '../../features/TabBar'
import { colors } from '../../ui/theme'

export default function TabsLayout() {
  const router = useRouter()
  useRealtimeSync()

  return (
    <>
      <Tabs
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.surface } }}
        tabBar={({ state, navigateToTab }) => (
          <>
            <PlannerBanner />
            <TabBar state={state} navigateToTab={navigateToTab} />
          </>
        )}
      >
        {/* The first tab opens at launch and is where the Android back button returns. */}
        <Tabs.Screen name="index" options={{ title: '캘린더' }} />
        <Tabs.Screen name="us" options={{ title: '우리' }} />
        <Tabs.Screen name="wishlist" options={{ title: '저장' }} />
        <Tabs.Screen name="ai" options={{ title: 'AI' }} />
      </Tabs>
      <DateCourseSheet onSaved={() => router.navigate('/')} />
    </>
  )
}
