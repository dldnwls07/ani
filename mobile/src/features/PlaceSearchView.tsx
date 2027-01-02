import { FlatList, StyleSheet, View } from 'react-native'
import { MAX_PLACE_QUERY_LENGTH } from '@/domain/course/entities/DateCourse'
import { usePlaceSearch } from '@/hooks/usePlaceSearch'
import { Icon } from '../ui/Icon'
import { Field, LoadingRow, Notice, Txt } from '../ui/primitives'
import { useSheetBottomPadding } from '../ui/Sheet'
import { borders, colors, MIN_TOUCH_TARGET, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'
import { PlaceRow } from './PlaceRow'

interface PlaceSearchViewProps {
  initialValue: string
  onSelect: (placeName: string) => void
}

/** Searches map places for a schedule while keeping direct text entry available. */
export function PlaceSearchView({ initialValue, onSelect }: PlaceSearchViewProps) {
  const paddingBottom = useSheetBottomPadding()
  const { text, setText, query, places, error, isSearching, retry } = usePlaceSearch(initialValue)

  return (
    <>
      <View style={styles.input}>
        <Field
          label="장소 이름"
          icon="search"
          value={text}
          onChangeText={setText}
          maxLength={MAX_PLACE_QUERY_LENGTH}
          returnKeyType="search"
          autoFocus
        />
        <Notice message={error} onRetry={retry} />
      </View>
      <FlatList
        data={places}
        keyExtractor={(place, index) => `${place.source}-${place.name}-${place.address}-${index}`}
        ListHeaderComponent={
          query !== '' ? (
            <Touchable
              accessibilityRole="button"
              accessibilityLabel={`${query} 그대로 쓰기`}
              onPress={() => onSelect(query)}
              style={styles.directRow}
            >
              <Icon name="location_on" size={18} color={colors.inkSoft} />
              <Txt variant="titleMd" numberOfLines={1} style={styles.directText}>
                {`"${query}" 그대로 쓰기`}
              </Txt>
            </Touchable>
          ) : undefined
        }
        renderItem={({ item }) => (
          <PlaceRow place={item} actionLabel="선택" onPress={() => onSelect(item.name)} />
        )}
        ListEmptyComponent={
          <>
            {isSearching && <LoadingRow label="장소를 찾고 있어요" />}
            {!isSearching && query !== '' && !error && (
              <Txt variant="bodySm" color={colors.inkMuted} style={styles.empty}>
                찾은 장소가 없어요
              </Txt>
            )}
          </>
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.list, { paddingBottom }]}
      />
    </>
  )
}

const styles = StyleSheet.create({
  input: { gap: space.sm, paddingHorizontal: space.xl, paddingTop: space.md },
  list: { paddingHorizontal: space.xl, paddingTop: space.sm },
  directRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: MIN_TOUCH_TARGET,
    paddingVertical: space.md,
    borderBottomWidth: borders.hairline,
    borderBottomColor: colors.hairline,
  },
  directText: { flex: 1 },
  empty: { paddingVertical: space.section, textAlign: 'center' },
})
