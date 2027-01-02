import { ScrollView, StyleSheet, View } from 'react-native'
import type { WishItem } from '@/domain/wishlist/entities/WishItem'
import { useWishForm } from '@/hooks/useWishForm'
import { WISH_CATEGORIES, WISH_CATEGORY_LABELS } from '@/hooks/wishCategories'
import { Button, Chip, Field, Notice, Txt } from '../ui/primitives'
import { Sheet, useSheetBottomPadding } from '../ui/Sheet'
import { space } from '../ui/theme'

interface WishSheetProps {
  visible: boolean
  onClose: () => void
  onSaved: (wish: WishItem) => void
}

export function WishSheet({ visible, onClose, onSaved }: WishSheetProps) {
  const paddingBottom = useSheetBottomPadding()
  const form = useWishForm({
    onSaved: (wish) => {
      onSaved(wish)
      onClose()
    },
  })
  const close = () => {
    form.clearError()
    onClose()
  }

  return (
    <Sheet visible={visible} onClose={close} title="장소 저장">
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
          label="저장하기"
          loading={form.saving}
          disabled={!form.canSave}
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
