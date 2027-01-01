import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { useDatePlannerStore } from '@/hooks/useDatePlannerStore'
import { Button, IconButton, Txt } from '../ui/primitives'
import { colors, radius, space } from '../ui/theme'

/** Progress and outcome of a course being generated while its sheet is closed. */
export function PlannerBanner() {
  const { isGenerating, result, error, isModalOpen, openModal, openResultModal, clear } =
    useDatePlannerStore()
  if (isModalOpen || (!isGenerating && !result && !error)) return null

  return (
    <View accessibilityLiveRegion="polite" style={styles.banner}>
      {isGenerating && <ActivityIndicator size="small" color={colors.inkSoft} />}
      <Txt variant="labelLg" style={styles.text}>
        {isGenerating ? '데이트 코스를 찾고 있어요' : (error ?? '데이트 코스를 찾았어요')}
      </Txt>
      {!isGenerating && (
        <>
          {error ? (
            <Button small kind="charcoal" label="다시 시도" onPress={() => openModal()} />
          ) : (
            <Button small kind="charcoal" label="확인하기" onPress={openResultModal} />
          )}
          <IconButton
            icon="close"
            label={error ? '알림 닫기' : '추천 결과 지우기'}
            onPress={clear}
          />
        </>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  banner: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginHorizontal: space.xl,
    marginBottom: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.lg,
  },
  text: { flex: 1 },
})
