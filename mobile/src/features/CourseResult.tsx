import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useShallow } from 'zustand/react/shallow'
import {
  COURSES_PER_RECOMMENDATION,
  DateCourseItem,
  lacksMeal,
} from '@/domain/course/entities/DateCourse'
import { sanitizeExternalUrl } from '@/domain/shared/url'
import { useDateCourse } from '@/hooks/useDateCourse'
import { useDatePlannerStore } from '@/hooks/useDatePlannerStore'
import { getPlaceCategoryLabel } from '@/hooks/wishCategories'
import { ChipRow } from '../ui/ChipRow'
import { Icon } from '../ui/Icon'
import { openLink } from '../ui/openLink'
import { Badge, Button, Chip, IconButton, Notice, Txt } from '../ui/primitives'
import { Screen, ScreenFooter } from '../ui/Screen'
import { colors, hitSlopFor, MIN_TOUCH_TARGET, radius, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'
import { RouteLinks } from './RouteLinks'
import { StopSheet } from './StopSheet'

interface CourseResultProps {
  /** Courses left today, or null while that is not known. */
  remaining: number | null
}

export function CourseResult({ remaining }: CourseResultProps) {
  const planner = useDatePlannerStore(
    useShallow((s) => ({
      result: s.result,
      courseIndex: s.courseIndex,
      isSaved: s.isSaved,
      isSwapping: s.isSwapping,
      swapError: s.swapError,
      answers: s.answers,
      selectCourse: s.selectCourse,
      clearSwapError: s.clearSwapError,
    }))
  )
  const course = useDateCourse()
  const [changing, setChanging] = useState<number | null>(null)
  const { result: recommendation, isSaved, isSwapping } = planner
  const { result, isLocked } = course
  if (!recommendation || !result) return null

  const { courses } = recommendation
  const dayLabel = course.parsedDate
    ? format(course.parsedDate, 'M월 d일 (EEE)', { locale: ko })
    : ''
  const first = result.items[0]
  const last = result.items[result.items.length - 1]
  const stops = result.items.map(({ place, lat, lng }) => ({ name: place, lat, lng }))

  return (
    <>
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
          !isSaved && (
            <ScreenFooter>
              <Button
                kind="outline"
                label={remaining === null ? '다시 추천' : `다시 추천 · ${remaining}번 남음`}
                disabled={course.saving || isSwapping || !remaining}
                onPress={course.generate}
              />
              <Button
                kind="charcoal"
                label="캘린더에 담기"
                loading={course.saving}
                disabled={isSwapping}
                onPress={() => void course.addToCalendar()}
                style={styles.grow}
              />
            </ScreenFooter>
          )
        }
      >
        {/* Another course for the same hours would only double what is in the calendar. */}
        {!isLocked && courses.length > 1 && (
          <ChipRow>
            {courses.map(({ theme, title }, index) => (
              <Chip
                key={index}
                kind={index === planner.courseIndex ? 'charcoal' : 'card'}
                label={`${index + 1}. ${theme || title}`}
                selected={index === planner.courseIndex}
                disabled={isSwapping || course.saving}
                onPress={() => planner.selectCourse(index)}
              />
            ))}
          </ChipRow>
        )}
        {courses.length < COURSES_PER_RECOMMENDATION && !isLocked && (
          <Txt variant="bodySm" color={colors.inkSoft}>
            지도에서 확인된 코스가 {courses.length}개뿐이라 그것만 보여드려요.
          </Txt>
        )}
        {lacksMeal(result, planner.answers?.foods ?? []) && !isLocked && (
          <Txt variant="bodySm" color={colors.inkSoft}>
            먹고 싶다고 한 음식을 파는 곳은 확인하지 못했어요. ‘다른 곳 보기’의 식당 목록에서 골라 보세요.
          </Txt>
        )}
        <View style={styles.heading}>
          <View style={styles.headerRow}>
            <Badge
              icon="verified"
              label="실제 장소 확인됨"
              background={colors.successTint}
              color={colors.onSuccessTint}
            />
            <Txt variant="labelSm" color={colors.inkSoft} tabular>
              {first && last ? `${first.time} – ${last.endTime ?? last.time}` : ''}
            </Txt>
          </View>
          <Txt variant="headlineMd" accessibilityRole="header">
            {result.title}
          </Txt>
          {Boolean(result.reason) && <Txt color={colors.inkSoft}>{result.reason}</Txt>}
        </View>
        <Notice message={course.saveError ?? course.generateError ?? planner.swapError} />
        {isSaved && (
          <View style={styles.saved}>
            <Notice tone="success" message="캘린더에 담았어요" />
            <RouteLinks stops={stops} transport={planner.answers?.transport ?? null} />
          </View>
        )}
        <View style={styles.timeline}>
          {result.items.map((item, index) => (
            <TimelineItem
              key={item.time}
              item={item}
              isLast={index === result.items.length - 1}
              onChange={isLocked ? undefined : () => setChanging(index)}
              disabled={isSwapping || course.saving}
            />
          ))}
        </View>
        <Txt variant="bodySm" color={colors.inkSoft}>
          예산은 참고용이에요. 가격과 영업시간은 가기 전에 확인해 주세요.
        </Txt>
      </Screen>
      <StopSheet
        course={result}
        itemIndex={changing}
        onClose={() => {
          setChanging(null)
          planner.clearSwapError()
        }}
      />
    </>
  )
}

interface TimelineItemProps {
  item: DateCourseItem
  isLast: boolean
  /** Missing once the course is in the calendar. */
  onChange?: () => void
  disabled: boolean
}

function TimelineItem({ item, isLast, onChange, disabled }: TimelineItemProps) {
  const mapUrl = sanitizeExternalUrl(item.mapUrl)
  const time = item.endTime ? `${item.time} – ${item.endTime}` : item.time

  return (
    <View style={styles.item}>
      <View style={styles.rail}>
        <View style={styles.railDot} />
        {!isLast && <View style={styles.railLine} />}
      </View>
      <View style={styles.itemCard}>
        <View style={styles.headerRow}>
          <Badge label={getPlaceCategoryLabel(item.category)} style={styles.category} />
          <Txt variant="labelSm" color={colors.inkSoft} tabular>
            {time}
          </Txt>
        </View>
        <View style={styles.itemText}>
          <Txt variant="titleLg">{item.place}</Txt>
          {Boolean(item.recommendation) && (
            <Txt variant="bodySm" color={colors.inkSoft}>
              {item.recommendation}
            </Txt>
          )}
        </View>
        <View style={styles.headerRow}>
          {mapUrl ? (
            <Touchable
              accessibilityRole="link"
              hitSlop={hitSlopFor(MIN_TOUCH_TARGET, 32)}
              onPress={() => void openLink(mapUrl)}
              style={styles.mapLink}
            >
              <Icon name="open_in_new" size={14} color={colors.inkSoft} />
              <Txt variant="labelSmStrong" color={colors.inkSoft}>
                {item.source === 'naver' ? '네이버 지도' : '카카오맵'}
              </Txt>
            </Touchable>
          ) : (
            <View />
          )}
          {onChange && (
            <Chip
              kind="card"
              label="다른 곳 보기"
              textVariant="labelSm"
              disabled={disabled}
              onPress={onChange}
            />
          )}
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  saved: { gap: space.md },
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
    backgroundColor: colors.primary,
    borderRadius: radius.full,
  },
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
  category: { flexShrink: 1, paddingHorizontal: space.sm, paddingVertical: 2 },
  itemText: { gap: space.xs },
  mapLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: 6,
    backgroundColor: colors.surface,
    borderRadius: radius.full,
  },
})
