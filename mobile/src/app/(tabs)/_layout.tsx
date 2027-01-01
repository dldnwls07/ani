import { useState } from 'react'
import { Tabs, useRouter } from 'expo-router'
import { useRealtimeSync } from '@/hooks/useRealtimeSync'
import { ChatSheet } from '../../features/ChatSheet'
import { DateCourseSheet } from '../../features/DateCourseSheet'
import { PlannerBanner } from '../../features/PlannerBanner'
import { TabBar } from '../../features/TabBar'
import { colors } from '../../ui/theme'

export default function TabsLayout() {
  const router = useRouter()
  const [isChatOpen, setIsChatOpen] = useState(false)
  useRealtimeSync()

  return (
    <>
      <Tabs
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.surface } }}
        tabBar={({ state, navigateToTab }) => (
          <>
            <PlannerBanner />
            <TabBar
              state={state}
              navigateToTab={navigateToTab}
              chatOpen={isChatOpen}
              onOpenChat={() => setIsChatOpen(true)}
            />
          </>
        )}
      >
        <Tabs.Screen name="index" options={{ title: '홈' }} />
        <Tabs.Screen name="calendar" options={{ title: '캘린더' }} />
        <Tabs.Screen name="wishlist" options={{ title: '저장' }} />
      </Tabs>
      <ChatSheet visible={isChatOpen} onClose={() => setIsChatOpen(false)} />
      <DateCourseSheet onSaved={() => router.navigate('/calendar')} />
    </>
  )
}
