import type { ComponentProps } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Tabs } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Icon, IconName } from '../ui/Icon'
import { Txt } from '../ui/primitives'
import { colors, MAX_CONTENT_WIDTH, space, TAB_BAR_HEIGHT } from '../ui/theme'

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0]

const TABS: Record<string, { label: string; icon: IconName; activeIcon: IconName }> = {
  index: { label: '홈', icon: 'home', activeIcon: 'home_fill' },
  calendar: { label: '달력', icon: 'calendar_today', activeIcon: 'calendar_today_fill' },
  wishlist: { label: '위시', icon: 'bookmark', activeIcon: 'bookmark_fill' },
}

export function TabBar({
  state,
  navigateToTab,
  onOpenChat,
}: Pick<TabBarProps, 'state' | 'navigateToTab'> & { onOpenChat: () => void }) {
  const insets = useSafeAreaInsets()

  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom }]}>
      <View accessibilityRole="tablist" accessibilityLabel="주요 메뉴" style={styles.row}>
        {state.routes.map((route, index) => {
          const tab = TABS[route.name]
          if (!tab) return null
          const focused = state.index === index
          return (
            <TabItem
              key={route.key}
              label={tab.label}
              icon={focused ? tab.activeIcon : tab.icon}
              focused={focused}
              role="tab"
              onPress={() => navigateToTab(route.key)}
            />
          )
        })}
        <TabItem
          label="우리 AI"
          icon="chat_bubble"
          focused={false}
          role="button"
          onPress={onOpenChat}
        />
      </View>
    </View>
  )
}

interface TabItemProps {
  label: string
  icon: IconName
  focused: boolean
  role: 'tab' | 'button'
  onPress: () => void
}

function TabItem({ label, icon, focused, role, onPress }: TabItemProps) {
  const color = focused ? colors.ink : colors.inkSoft
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={role === 'tab' ? { selected: focused } : undefined}
      onPress={onPress}
      style={styles.item}
    >
      <Icon name={icon} size={20} color={color} />
      <Txt variant="labelSm" color={color}>
        {label}
      </Txt>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.hairline },
  row: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    height: TAB_BAR_HEIGHT - 1,
    alignSelf: 'center',
    flexDirection: 'row',
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xs },
})
