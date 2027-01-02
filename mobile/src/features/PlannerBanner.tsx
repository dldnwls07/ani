import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useDatePlannerStore } from '@/hooks/useDatePlannerStore'
import { Button, IconButton, Txt } from '../ui/primitives'
import { colors, radius, space } from '../ui/theme'

/** Progress and outcome of a course while another tab is open. */
export function PlannerBanner() {
  const router = useRouter()
  const { isGenerating, result, isSaved, error, dismiss } = useDatePlannerStore()
  if (!isGenerating && !error && (!result || isSaved)) return null

  return (
    <View accessibilityLiveRegion="polite" style={styles.banner}>
      {isGenerating && <ActivityIndicator size="small" color={colors.inkSoft} />}
      <Txt variant="labelLg" style={styles.text}>
        {isGenerating ? '데이트 코스를 찾고 있어요' : (error ?? '데이트 코스를 찾았어요')}
      </Txt>
      {!isGenerating && (
        <>
          <Button
            small
            kind="charcoal"
            label={result ? '확인하기' : '다시 시도'}
            onPress={() => router.navigate('/course')}
          />
          <IconButton
            icon="close"
            label={error ? '알림 닫기' : '추천 결과 지우기'}
            onPress={dismiss}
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
