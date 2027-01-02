import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import type { DateCourse, DateCourseItem } from '@/application/course/usecases/DatePlannerUseCase'
import { sanitizeExternalUrl } from '@/domain/shared/url'
import { useDateCourse } from '@/hooks/useDateCourse'
import { getPlaceCategoryLabel } from '@/hooks/wishCategories'
import { openLink } from '../ui/openLink'
import { Badge, Button, IconButton, Notice, Txt } from '../ui/primitives'
import { Screen, ScreenFooter } from '../ui/Screen'
import { colors, hitSlopFor, MIN_TOUCH_TARGET, radius, space, typography } from '../ui/theme'
import { Touchable } from '../ui/Touchable'

interface CourseResultProps {
  result: DateCourse
  /** Courses left today, or null while that is not known. */
  remaining: number | null
}

export function CourseResult({ result, remaining }: CourseResultProps) {
  const router = useRouter()
  const course = useDateCourse({ onSaved: () => router.navigate('/') })
  const dayLabel = course.parsedDate
    ? format(course.parsedDate, 'M월 d일 (EEE)', { locale: ko })
    : ''
  const first = result.items[0]
  const last = result.items[result.items.length - 1]

  return (
    <Screen
      header={
        <>
          <Txt variant="labelLg" color={colors.inkSoft}>
            {dayLabel} 추천 코스
          </Txt>
          <IconButton icon="close" label="추천 결과 지우기" onPress={course.reset} />
        </>
      }
      footer={
        <ScreenFooter>
          <Button
            kind="outline"
            label={remaining === null ? '다시 추천' : `다시 추천 · ${remaining}번 남음`}
            disabled={course.saving || !remaining}
            onPress={course.generate}
          />
          <Button
            kind="charcoal"
            label="캘린더에 담기"
            loading={course.saving}
            onPress={() => void course.addToCalendar()}
            style={styles.grow}
          />
        </ScreenFooter>
      }
    >
      <View style={styles.heading}>
        <View style={styles.headerRow}>
          {course.isVerified ? (
            <Badge
              icon="verified"
              label="실제 장소 확인됨"
              background={colors.successTint}
              color={colors.onSuccessTint}
            />
          ) : (
            <View />
          )}
          <Txt variant="labelSm" color={colors.inkSoft} tabular>
            {first && last ? `${first.time} – ${last.endTime ?? last.time}` : ''}
          </Txt>
        </View>
        <Txt variant="headlineMd" accessibilityRole="header">
          {result.title}
        </Txt>
        {Boolean(result.reason) && <Txt color={colors.inkSoft}>{result.reason}</Txt>}
      </View>
      <Notice message={course.saveError ?? course.generateError} />
      <View style={styles.timeline}>
        {result.items.map((item, index) => (
          <TimelineItem
            key={`${item.time}-${item.place}`}
            item={item}
            isLast={index === result.items.length - 1}
          />
        ))}
      </View>
      <Txt variant="bodySm" color={colors.inkSoft}>
        예산은 참고용이에요. 가격과 영업시간은 가기 전에 확인해 주세요.
      </Txt>
    </Screen>
  )
}

function TimelineItem({ item, isLast }: { item: DateCourseItem; isLast: boolean }) {
  const isRecommended = item.isAI !== false
  const mapUrl = sanitizeExternalUrl(item.mapUrl)
  const time = item.endTime ? `${item.time} – ${item.endTime}` : item.time

  return (
    <View style={styles.item}>
      <View style={styles.rail}>
        <View style={[styles.railDot, isRecommended && styles.railDotRecommended]} />
        {!isLast && <View style={styles.railLine} />}
      </View>
      <View style={[styles.itemCard, !isRecommended && styles.existingCard]}>
        <View style={styles.headerRow}>
          <View style={styles.itemLabels}>
            <Txt
              variant="labelSm"
              color={isRecommended ? colors.onPrimaryTint : colors.inkSoft}
            >
              {isRecommended ? '추천 장소' : '기존 일정'}
            </Txt>
            {isRecommended && Boolean(item.category) && (
              <Badge label={getPlaceCategoryLabel(item.category)} style={styles.category} />
            )}
          </View>
          <Txt variant="labelSm" color={colors.inkSoft} tabular>
            {time}
          </Txt>
        </View>
        <View style={styles.itemText}>
          <Txt variant={isRecommended ? 'titleLg' : 'titleMd'}>{item.place}</Txt>
          {isRecommended && Boolean(item.recommendation) && (
            <Txt variant="bodySm" color={colors.inkSoft}>
              {item.recommendation}
            </Txt>
          )}
        </View>
        {isRecommended && mapUrl && (
          <Touchable
            accessibilityRole="link"
            hitSlop={hitSlopFor(MIN_TOUCH_TARGET, typography.labelSm.lineHeight)}
            onPress={() => void openLink(mapUrl)}
            style={styles.mapLink}
          >
            <Txt variant="labelSm" color={colors.inkSoft} style={styles.link}>
              {item.source === 'naver' ? '네이버 지도' : '카카오맵'}
            </Txt>
          </Touchable>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  mapLink: { alignSelf: 'flex-start' },
  heading: { gap: space.sm },
  grow: { flex: 1 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  timeline: { gap: space.lg },
  item: { flexDirection: 'row', gap: space.md },
  rail: { alignItems: 'center', paddingTop: space.xs },
  railDot: {
    width: 10,
    height: 10,
    backgroundColor: colors.outline,
    borderWidth: 2,
    borderColor: colors.surface,
    borderRadius: radius.full,
  },
  railDotRecommended: { backgroundColor: colors.primary, borderWidth: 0 },
  railLine: { flex: 1, width: 1, marginVertical: space.xs, backgroundColor: colors.hairline },
  itemCard: {
    flex: 1,
    gap: space.sm,
    padding: space.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.lg,
  },
  existingCard: { gap: space.xs, backgroundColor: colors.track, borderStyle: 'dashed' },
  itemLabels: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  category: { flexShrink: 1, paddingHorizontal: space.sm, paddingVertical: 2 },
  itemText: { gap: space.xs },
  link: { textDecorationLine: 'underline' },
})
