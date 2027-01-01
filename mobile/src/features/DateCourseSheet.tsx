import { useEffect } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import type {
  DateCourse,
  DateCourseItem,
} from '@/application/schedule/usecases/DatePlannerUseCase'
import { sanitizeExternalUrl } from '@/domain/shared/url'
import { useCalendar } from '@/hooks/useCalendar'
import { useDateCourse } from '@/hooks/useDateCourse'
import { getPlaceCategoryLabel } from '@/hooks/wishCategories'
import { openLink } from '../ui/openLink'
import { Badge, Button, Card, IconButton, Notice, Txt } from '../ui/primitives'
import { Sheet, useSheetBottomPadding } from '../ui/Sheet'
import { colors, hitSlopFor, MIN_TOUCH_TARGET, radius, space, typography } from '../ui/theme'
import { Touchable } from '../ui/Touchable'
import { MonthGrid, MonthNavigation } from './MonthGrid'

export function DateCourseSheet({ onSaved }: { onSaved: () => void }) {
  const course = useDateCourse({ onSaved })
  const paddingBottom = useSheetBottomPadding(space.lg)
  const { result } = course

  if (!result) {
    return (
      <Sheet
        visible={course.isOpen}
        onClose={course.close}
        title="데이트 코스 추천"
        subtitle="기존 일정과 저장한 장소를 반영해 실제 장소를 찾아요"
      >
        {course.isGenerating ? (
          <View style={[styles.generating, { paddingBottom }]}>
            <ActivityIndicator color={colors.inkSoft} />
            <Txt color={colors.inkSoft}>코스를 찾고 있어요. 닫아도 계속 진행돼요.</Txt>
          </View>
        ) : (
          <DatePick course={course} paddingBottom={paddingBottom} />
        )}
      </Sheet>
    )
  }

  const dayLabel = course.parsedDate
    ? format(course.parsedDate, 'M월 d일 (EEE)', { locale: ko })
    : ''

  return (
    <Sheet
      visible={course.isOpen}
      onClose={course.close}
      paperTop={
        <>
          <Txt variant="labelMd" color={colors.inkSoft}>
            {dayLabel} 추천 코스
          </Txt>
          <IconButton icon="close" label="닫기" onPress={course.close} style={styles.close} />
        </>
      }
      header={<CourseHeader result={result} isVerified={course.isVerified} />}
    >
      <ScrollView style={styles.shrink} contentContainerStyle={styles.timeline}>
        <Notice message={course.saveError} />
        {result.items.map((item, index) => (
          <TimelineItem
            key={`${item.time}-${item.place}`}
            item={item}
            isLast={index === result.items.length - 1}
          />
        ))}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom }]}>
        <Button
          kind="outline"
          label="다시 추천"
          disabled={course.saving}
          onPress={course.generate}
        />
        <Button
          kind="charcoal"
          label="추천 일정 캘린더에 담기"
          loading={course.saving}
          onPress={() => void course.addToCalendar()}
          style={styles.grow}
        />
      </View>
    </Sheet>
  )
}

function DatePick({
  course,
  paddingBottom,
}: {
  course: ReturnType<typeof useDateCourse>
  paddingBottom: number
}) {
  const calendar = useCalendar()
  const { setLocalDate } = course
  const selected = format(calendar.selectedDate, 'yyyy-MM-dd')

  useEffect(() => setLocalDate(selected), [selected, setLocalDate])

  return (
    <ScrollView contentContainerStyle={[styles.pick, { paddingBottom }]}>
      <Notice message={course.generateError} />
      <View style={styles.monthHeader}>
        <Txt variant="titleLg" tabular>
          {calendar.formatTitle()}
        </Txt>
        <MonthNavigation calendar={calendar} />
      </View>
      <Card style={styles.monthCard}>
        <MonthGrid calendar={calendar} />
      </Card>
      <Button
        kind="charcoal"
        label={`${format(calendar.selectedDate, 'M월 d일', { locale: ko })} 코스 추천받기`}
        onPress={course.generate}
      />
    </ScrollView>
  )
}

function CourseHeader({ result, isVerified }: { result: DateCourse; isVerified: boolean }) {
  const first = result.items[0]
  const last = result.items[result.items.length - 1]
  const range = first && last ? `${first.time} – ${last.endTime ?? last.time}` : ''

  return (
    <>
      <View style={styles.headerRow}>
        {isVerified ? (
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
          {range}
        </Txt>
      </View>
      <Txt variant="headlineMd" accessibilityRole="header">
        {result.title}
      </Txt>
    </>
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
  shrink: { flexShrink: 1 },
  grow: { flex: 1 },
  mapLink: { alignSelf: 'flex-start' },
  generating: { alignItems: 'center', gap: space.md, paddingTop: 48, paddingHorizontal: space.xl },
  pick: { gap: space.lg, padding: space.xl },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthCard: { padding: space.lg },
  close: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.full,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  timeline: { gap: space.lg, padding: space.xl },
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
  footer: {
    flexDirection: 'row',
    gap: space.md,
    paddingHorizontal: space.xl,
    paddingTop: space.lg,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
})
