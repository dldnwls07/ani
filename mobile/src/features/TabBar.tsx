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
  onOpenChat,
}: Pick<TabBarProps, 'state' | 'navigateToTab'> & { onOpenChat: () => void }) {
  const insets = useSafeAreaInsets()

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.sm) }]}>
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
          icon="auto_awesome"
          focused={false}
          isAction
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
  isAction?: boolean
  role: 'tab' | 'button'
  onPress: () => void
}

function TabItem({ label, icon, focused, isAction = false, role, onPress }: TabItemProps) {
  const iconColor = isAction
    ? colors.onCharcoal
    : focused
      ? colors.primary
      : colors.inkSoft
  const labelColor = isAction
    ? colors.ink
    : focused
      ? colors.primary
      : colors.inkSoft
  const labelVariant = isAction || focused ? 'labelSmStrong' : 'labelSm'

  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={role === 'tab' ? { selected: focused } : undefined}
      android_ripple={
        Platform.OS === 'android' ? { color: colors.primaryTint, borderless: true } : undefined
      }
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && Platform.OS === 'ios' && styles.pressed]}
    >
      <View
        style={[
          styles.pill,
          focused && styles.pillActive,
          isAction && styles.pillAction,
        ]}
      >
        <Icon name={icon} size={isAction ? 19 : 22} color={iconColor} />
      </View>
      <Txt variant={labelVariant} color={labelColor}>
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
    paddingTop: space.sm,
    ...shadows.tabBar,
  },
  row: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    minHeight: TAB_BAR_HEIGHT - space.sm,
    alignSelf: 'center',
    flexDirection: 'row',
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
  pill: {
    width: 52,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  pillActive: { backgroundColor: colors.primaryTint },
  pillAction: { backgroundColor: colors.charcoal },
  pressed: { opacity: motion.iosPressOpacity },
})
