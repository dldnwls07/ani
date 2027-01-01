import { ScrollView, StyleSheet, View } from 'react-native'
import { useWishlist } from '@/hooks/useWishlist'
import { Button, Chip, Field, Notice, Txt } from '../ui/primitives'
import { Sheet, useSheetBottomPadding } from '../ui/Sheet'
import { space } from '../ui/theme'
import { WISH_CATEGORIES, WISH_CATEGORY_LABELS } from '@/hooks/wishCategories'

export function WishSheet({ form }: { form: ReturnType<typeof useWishlist>['form'] }) {
  const paddingBottom = useSheetBottomPadding()

  return (
    <Sheet visible={form.isOpen} onClose={form.close} title="위시 추가">
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.content, { paddingBottom }]}
      >
        <Notice message={form.error} />
        <Field
          label="장소명"
          placeholder="가고 싶은 곳 이름"
          value={form.title}
          onChangeText={form.setTitle}
        />
        <View style={styles.group}>
          <Txt variant="labelMd">카테고리</Txt>
          <View style={styles.chips}>
            {WISH_CATEGORIES.map((category) => {
              const selected = category === form.category
              return (
                <Chip
                  key={category}
                  label={WISH_CATEGORY_LABELS[category]}
                  kind={selected ? 'charcoal' : 'card'}
                  selected={selected}
                  onPress={() => form.setCategory(category)}
                />
              )
            })}
          </View>
        </View>
        <Field
          label="참고 링크 (선택)"
          icon="link"
          placeholder="네이버 지도나 인스타그램 링크"
          keyboardType="url"
          autoCapitalize="none"
          autoCorrect={false}
          value={form.url}
          onChangeText={form.setUrl}
        />
        <Button
          label="위시 저장"
          loading={form.saving}
          disabled={!form.title.trim()}
          onPress={() => void form.save()}
          style={styles.save}
        />
      </ScrollView>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  content: { gap: space.lg, padding: space.xl },
  group: { gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  save: { marginTop: space.sm },
})
