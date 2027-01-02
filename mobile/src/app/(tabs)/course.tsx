import { useCallback } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { useCourseSetup } from '@/hooks/useCourseSetup'
import { useDatePlannerStore } from '@/hooks/useDatePlannerStore'
import { CourseResult } from '../../features/CourseResult'
import { CourseSurvey } from '../../features/CourseSurvey'
import { LoadingRow, Notice, Txt } from '../../ui/primitives'
import { Screen } from '../../ui/Screen'
import { colors, space } from '../../ui/theme'

export default function CourseScreen() {
  const { isGenerating, result, targetDate } = useDatePlannerStore()
  const { setup, error, reload } = useCourseSetup()

  // The partner may have answered, or a new day begun, since the tab was last open.
  useFocusEffect(useCallback(() => reload(), [reload]))

  if (result) return <CourseResult result={result} remaining={setup?.remaining ?? null} />

  // What the partner avoids must be known before a course is made, so nothing is asked until then.
  // A later reload that fails keeps the answers given so far.
  if (!isGenerating && setup) {
    return <CourseSurvey key={targetDate} setup={setup} />
  }

  return (
    <Screen header={<Txt variant="headlineMd">데이트 코스</Txt>}>
      {isGenerating ? (
        <View accessibilityLiveRegion="polite" style={styles.generating}>
          <ActivityIndicator color={colors.inkSoft} />
          <Txt color={colors.inkSoft}>코스를 찾고 있어요. 다른 탭을 봐도 계속 진행돼요.</Txt>
        </View>
      ) : error ? (
        <Notice message={error} onRetry={reload} />
      ) : (
        <LoadingRow label="불러오는 중" />
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  generating: { alignItems: 'center', gap: space.md, paddingTop: 48 },
})
