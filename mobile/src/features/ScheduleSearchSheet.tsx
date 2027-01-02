import { SectionList, StyleSheet, View } from 'react-native'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import type { Schedule } from '@/domain/schedule/entities/Schedule'
import { getScheduleKey } from '@/domain/schedule/utils/recurrence'
import {
  ATTENDEE_LABELS,
  getColorLabel,
  getScheduleOwner,
  getScheduleRecurrenceLabel,
  getScheduleTimeLabel,
} from '@/hooks/scheduleLabels'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useScheduleSearch } from '@/hooks/useScheduleSearch'
import { Field, LoadingRow, Notice, Txt } from '../ui/primitives'
import { Sheet, useSheetBottomPadding } from '../ui/Sheet'
import { borders, colors, ownerMeta, radius, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'
import { ColorDot } from './ColorDot'

interface ScheduleSearchSheetProps {
  visible: boolean
  onClose: () => void
  onSelect: (schedule: Schedule) => void
}

export function ScheduleSearchSheet({ visible, onClose, onSelect }: ScheduleSearchSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title="일정 검색" heightRatio={0.85}>
      <Search onSelect={onSelect} />
    </Sheet>
  )
}

function Search({ onSelect }: Pick<ScheduleSearchSheetProps, 'onSelect'>) {
  const userId = useAuthStore((s) => s.user?.id)
  const paddingBottom = useSheetBottomPadding()
  const { text, setText, upcoming, past, error, isSearching, retry } = useScheduleSearch()
  const sections: { key: string; title: string | null; data: readonly Schedule[] }[] = [
    { key: 'upcoming', title: null, data: upcoming },
    { key: 'past', title: '지난 일정', data: past },
  ].filter(({ data }) => data.length > 0)

  return (
    <>
      <View style={styles.input}>
        <Field
          label="제목, 장소, 메모"
          icon="search"
          value={text}
          onChangeText={setText}
          maxLength={100}
          returnKeyType="search"
          autoFocus
        />
        <Notice message={error} onRetry={retry} />
      </View>
      <SectionList
        sections={sections}
        keyExtractor={getScheduleKey}
        renderItem={({ item }) => (
          <ResultRow schedule={item} userId={userId} onPress={() => onSelect(item)} />
        )}
        renderSectionHeader={({ section: { title } }) =>
          title ? (
            <Txt variant="labelMd" color={colors.inkMuted} accessibilityRole="header" style={styles.heading}>
              {title}
            </Txt>
          ) : null
        }
        ListEmptyComponent={
          <>
            {isSearching && <LoadingRow label="일정을 찾고 있어요" />}
            {!isSearching && text.trim() !== '' && !error && (
              <Txt variant="bodySm" color={colors.inkMuted} style={styles.empty}>
                찾은 일정이 없어요
              </Txt>
            )}
          </>
        }
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.list, { paddingBottom }]}
      />
    </>
  )
}

function ResultRow({ schedule, userId, onPress }: {
  schedule: Schedule
  userId: string | undefined
  onPress: () => void
}) {
  const owner = getScheduleOwner(schedule, userId)
  const day = new Date(schedule.startDatetime)
  const when = [
    format(day, 'yyyy년 M월 d일 (EEEEE)', { locale: ko }),
    getScheduleTimeLabel(schedule, day),
    getScheduleRecurrenceLabel(schedule),
  ]
    .filter(Boolean)
    .join(' · ')
  const place = schedule.locationData?.name
  return (
    <Touchable
      accessibilityRole="button"
      accessibilityLabel={[schedule.title, getColorLabel(schedule), ATTENDEE_LABELS[owner], when, place]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint="달력에서 그날을 보여줘요"
      onPress={onPress}
      style={styles.row}
    >
      <View style={[styles.ribbon, { backgroundColor: ownerMeta[owner].dot }]} />
      <View style={styles.text}>
        <Txt variant="titleMd" numberOfLines={2}>
          <ColorDot color={schedule.color} />
          {schedule.title}
        </Txt>
        <Txt variant="bodySm" color={colors.inkMuted} tabular>
          {when}
        </Txt>
        {place && (
          <Txt variant="bodySm" color={colors.inkSoft} numberOfLines={1}>
            {place}
          </Txt>
        )}
      </View>
    </Touchable>
  )
}

const styles = StyleSheet.create({
  input: { gap: space.sm, paddingHorizontal: space.xl, paddingTop: space.md },
  list: { paddingHorizontal: space.xl, paddingTop: space.sm },
  heading: { paddingTop: space.section, paddingBottom: space.sm },
  empty: { paddingVertical: space.section, textAlign: 'center' },
  row: {
    flexDirection: 'row',
    gap: space.md,
    paddingVertical: space.md,
    borderBottomWidth: borders.hairline,
    borderBottomColor: colors.hairline,
  },
  ribbon: { width: borders.ribbon, borderRadius: radius.full },
  text: { flex: 1, gap: 2 },
})
