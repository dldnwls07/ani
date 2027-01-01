import { useCallback, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { sanitizeExternalUrl } from '@/domain/shared/url'
import type { WishCategory, WishItem } from '@/domain/wishlist/entities/WishItem'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import { useWishlist } from '@/hooks/useWishlist'
import { WishSheet } from '../../features/WishSheet'
import { WISH_CATEGORY_LABELS } from '@/hooks/wishCategories'
import { openLink } from '../../ui/openLink'
import { Badge, Button, Card, Chip, IconButton, LoadingRow, Notice, Txt } from '../../ui/primitives'
import { Screen } from '../../ui/Screen'
import { colors, space } from '../../ui/theme'

type Filter = WishCategory | 'ALL'

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'ALL', label: '전체' },
  ...(['RESTAURANT', 'CAFE', 'EXHIBITION', 'TRIP'] as const).map((value) => ({
    value,
    label: WISH_CATEGORY_LABELS[value],
  })),
]

export default function WishlistScreen() {
  const { wishlist, isLoaded, reload, retry, error, clearError, agreeingId, toggleAgree, form } =
    useWishlist()
  const [filter, setFilter] = useState<Filter>('ALL')
  // Tabs stay mounted, so pick up the partner's changes whenever this one is shown.
  useFocusEffect(useCallback(() => reload(), [reload]))

  const visible = wishlist.filter((wish) => filter === 'ALL' || wish.category === filter)

  return (
    <>
      <Screen
        header={
          <>
            <Txt variant="headlineMd" accessibilityRole="header">
              위시리스트
            </Txt>
            <Button small kind="primary" icon="add" label="추가" onPress={form.open} />
          </>
        }
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityLabel="카테고리 필터"
          style={styles.filters}
          contentContainerStyle={styles.filtersContent}
        >
          {FILTERS.map(({ value, label }) => (
            <Chip
              key={value}
              label={label}
              kind={value === filter ? 'charcoal' : 'card'}
              selected={value === filter}
              onPress={() => setFilter(value)}
            />
          ))}
        </ScrollView>
        {/* Nothing has loaded yet, so the error is about loading. */}
        <Notice message={error} onDismiss={clearError} onRetry={isLoaded ? undefined : retry} />
        <View style={styles.list}>
          {visible.map((wish) => (
            <WishCard
              key={wish.id}
              wish={wish}
              agreeing={agreeingId === wish.id}
              onToggle={() => void toggleAgree(wish)}
            />
          ))}
          {!isLoaded && !error && <LoadingRow label="위시리스트를 불러오고 있어요" />}
          {isLoaded && !error && visible.length === 0 && (
            <Card>
              <Txt variant="titleMd">
                {filter === 'ALL'
                  ? '아직 담아둔 곳이 없어요'
                  : `담아둔 ${WISH_CATEGORY_LABELS[filter]} 위시가 없어요`}
              </Txt>
              <Txt variant="bodySm" color={colors.inkSoft}>
                함께 가고 싶은 곳을 추가해 보세요
              </Txt>
            </Card>
          )}
        </View>
      </Screen>
      <WishSheet form={form} />
    </>
  )
}

function WishCard({
  wish,
  agreeing,
  onToggle,
}: {
  wish: WishItem
  agreeing: boolean
  onToggle: () => void
}) {
  const user = useAuthStore((s) => s.user)
  const partner = useCoupleStore((s) => s.partner)
  const url = sanitizeExternalUrl(wish.pioneerUrl)

  const agreedByMe = Boolean(user && wish.agreedBy.includes(user.id))
  const agreedByPartner = Boolean(partner && wish.agreedBy.includes(partner.id))
  const agreeLabel = agreedByMe
    ? agreedByPartner
      ? '서로 찜함'
      : '내가 찜함'
    : agreedByPartner
      ? '상대가 찜함'
      : '같이 가기'
  const creator = [user, partner].find((person) => person?.id === wish.creatorId)

  return (
    <Card>
      <View style={styles.row}>
        <Badge label={WISH_CATEGORY_LABELS[wish.category]} style={styles.category} />
        {url ? (
          <IconButton
            icon="open_in_new"
            label={`${wish.title} 링크 열기`}
            color={colors.inkSoft}
            onPress={() => void openLink(url)}
          />
        ) : (
          <View style={styles.linkSpace} />
        )}
      </View>
      <Txt variant="titleLg">{wish.title}</Txt>
      <View style={[styles.row, styles.footer]}>
        <Chip
          label={agreeLabel}
          icon={agreedByMe ? 'favorite_fill' : 'favorite'}
          kind={agreedByMe ? 'tint' : 'track'}
          textVariant="labelSm"
          selected={agreedByMe}
          loading={agreeing}
          onPress={onToggle}
          style={styles.agree}
        />
        {creator && (
          <Txt variant="bodySm" color={colors.inkSoft}>
            {creator.nickname} 추가
          </Txt>
        )}
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  filters: { marginHorizontal: -space.xl, flexGrow: 0 },
  filtersContent: { gap: space.sm, paddingHorizontal: space.xl },
  list: { gap: space.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  category: { alignSelf: 'center' },
  linkSpace: { height: 32 },
  footer: { paddingTop: space.xs },
  agree: { paddingHorizontal: space.md, paddingVertical: space.xs },
})
