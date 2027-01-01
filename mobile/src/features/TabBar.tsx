import type { ComponentProps } from 'react'
import { Platform, Pressable, StyleSheet, View } from 'react-native'
import { Tabs } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Icon, IconName } from '../ui/Icon'
import { Txt } from '../ui/primitives'
import { borders, colors, MAX_CONTENT_WIDTH, motion, radius, shadows, space, TAB_BAR_HEIGHT } from '../ui/theme'

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0]

const TABS: Record<string, { label: string; icon: IconName; activeIcon: IconName }> = {
  index: { label: '홈', icon: 'home', activeIcon: 'home_fill' },
  calendar: { label: '달력', icon: 'calendar_today', activeIcon: 'calendar_today_fill' },
  wishlist: { label: '위시', icon: 'bookmark', activeIcon: 'bookmark_fill' },
}

export function TabBar({
  state,
  navigateToTab,
  chatOpen = false,
  onOpenChat,
}: Pick<TabBarProps, 'state' | 'navigateToTab'> & {
  chatOpen?: boolean
  onOpenChat: () => void
}) {
  const insets = useSafeAreaInsets()

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.xs) }]}>
      <View accessibilityRole="tablist" accessibilityLabel="주요 메뉴" style={styles.row}>
        {state.routes.map((route, index) => {
          const tab = TABS[route.name]
          if (!tab) return null
          const active = state.index === index && !chatOpen
          return (
            <TabItem
              key={route.key}
              label={tab.label}
              icon={active ? tab.activeIcon : tab.icon}
              active={active}
              role="tab"
              onPress={() => navigateToTab(route.key)}
            />
          )
        })}
        <TabItem
          label="비서"
          icon={chatOpen ? 'chat_bubble_fill' : 'chat_bubble'}
          active={chatOpen}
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
  active: boolean
  role: 'tab' | 'button'
  onPress: () => void
}

function TabItem({ label, icon, active, role, onPress }: TabItemProps) {
  const color = active ? colors.primary : colors.inkMuted
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={role === 'tab' ? { selected: active } : { expanded: active }}
      android_ripple={
        Platform.OS === 'android' ? { color: colors.track, borderless: true } : undefined
      }
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && Platform.OS === 'ios' && styles.pressed]}
    >
      {active && <View style={styles.indicator} />}
      <Icon name={icon} size={22} color={color} />
      <Txt variant={active ? 'labelSmStrong' : 'labelSm'} color={color}>
        {label}
      </Txt>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.card,
    borderTopWidth: borders.hairline,
    borderTopColor: colors.hairline,
    ...shadows.tabBar,
  },
  row: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    minHeight: TAB_BAR_HEIGHT,
    alignSelf: 'center',
    flexDirection: 'row',
  },
  item: {
    flex: 1,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingTop: 6,
    paddingBottom: 4,
  },
  indicator: {
    position: 'absolute',
    top: 0,
    width: 20,
    height: 2,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  pressed: { opacity: motion.iosPressOpacity },
})
