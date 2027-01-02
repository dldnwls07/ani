import { Tabs } from 'expo-router'
import { useRealtimeSync } from '@/hooks/useRealtimeSync'
import { useReminderSync } from '@/hooks/useReminderSync'
import { PlannerBanner } from '../../features/PlannerBanner'
import { TabBar } from '../../features/TabBar'
import { colors } from '../../ui/theme'

export default function TabsLayout() {
  useRealtimeSync()
  useReminderSync()

  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.surface } }}
      tabBar={({ state, navigateToTab }) => (
        <>
          {state.routes[state.index].name !== 'course' && <PlannerBanner />}
          <TabBar state={state} navigateToTab={navigateToTab} />
        </>
      )}
    >
      {/* The first tab opens at launch and is where the Android back button returns. */}
      <Tabs.Screen name="index" options={{ title: '캘린더' }} />
      <Tabs.Screen name="us" options={{ title: '우리' }} />
      <Tabs.Screen name="wishlist" options={{ title: '저장' }} />
      <Tabs.Screen name="course" options={{ title: '코스' }} />
    </Tabs>
  )
}
