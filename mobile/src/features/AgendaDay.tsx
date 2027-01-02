import { ReactNode, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import type { Anniversary } from '@/domain/couple/entities/Anniversary'
import type { Schedule } from '@/domain/schedule/entities/Schedule'
import { getScheduleKey } from '@/domain/schedule/utils/recurrence'
import {
  ATTENDEE_LABELS,
  getColorLabel,
  getPrivacyLabel,
  getScheduleEndTime,
  getScheduleOwner,
  getScheduleRecurrenceLabel,
  getScheduleShortTime,
  getScheduleTimeLabel,
} from '@/hooks/scheduleLabels'
import { Icon } from '../ui/Icon'
import { Card, IconButton, Txt } from '../ui/primitives'
import { borders, colors, ownerMeta, radius, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'
import { ColorDot } from './ColorDot'
import { DeleteButton } from './DeleteButton'

interface AgendaDayProps {
  day: Date
  schedules: readonly Schedule[]
  anniversaries: readonly Anniversary[]
  milestones?: readonly string[]
  userId: string | undefined
  onEdit: (schedule: Schedule) => void
  onDeleteAnniversary: (id: string) => Promise<void>
}

/** Everything on one day: milestones and saved anniversaries first, then schedules by start time. */
export function AgendaDay(props: AgendaDayProps) {
  const { day, schedules, anniversaries, milestones = [], userId, onEdit, onDeleteAnniversary } = props
  return (
    <>
      {milestones.map((title) => (
        <MilestoneRow key={title} title={title} />
      ))}
      {anniversaries.map((anniversary) => (
        <AnniversaryRow
          key={anniversary.id}
          anniversary={anniversary}
          onDelete={() => onDeleteAnniversary(anniversary.id)}
        />
      ))}
      {schedules.map((schedule) => (
        <ScheduleRow
          key={getScheduleKey(schedule)}
          schedule={schedule}
          day={day}
          userId={userId}
          onEdit={() => onEdit(schedule)}
        />
      ))}
    </>
  )
}

function MilestoneRow({ title }: { title: string }) {
  return (
    <Card style={styles.anniversary}>
      <AnniversaryHeader title={title} caption="함께한 기념일" />
    </Card>
  )
}

function AnniversaryHeader({
  title,
  caption,
  children,
}: {
  title: string
  caption: string
  children?: ReactNode
}) {
  return (
    <View style={styles.anniversaryHeader}>
      <View style={[styles.ribbon, { backgroundColor: colors.primary }]} />
      <View style={styles.anniversaryIcon}>
        <Icon name="favorite_fill" size={16} color={colors.primary} />
      </View>
      <View style={styles.text}>
        <Txt variant="titleMd" color={colors.onPrimaryTint}>
          {title}
        </Txt>
        <Txt variant="bodySm" color={colors.onPrimaryTint}>
          {caption}
        </Txt>
      </View>
      {children}
    </View>
  )
}

function ScheduleRow({
  schedule,
  day,
  userId,
  onEdit,
}: {
  schedule: Schedule
  day: Date
  userId: string | undefined
  onEdit: () => void
}) {
  const privacy = getPrivacyLabel(schedule.scheduleType)
  const owner = getScheduleOwner(schedule, userId)
  const meta = ownerMeta[owner]

  const shortTime = getScheduleShortTime(schedule, day)
  const endTime = getScheduleEndTime(schedule, day)
  const timeLabel = getScheduleTimeLabel(schedule, day)
  // The time column already says it, unless the schedule spans days.
  const extraTime = endTime || timeLabel === shortTime ? null : timeLabel
  const origin = schedule.isExternal ? '아이폰 달력' : null
  const details = [extraTime, getScheduleRecurrenceLabel(schedule), origin].filter(Boolean).join(' · ')

  return (
    <Touchable
      accessibilityRole="button"
      // The row is one button, so its label carries everything the row shows.
      accessibilityLabel={[
        schedule.title,
        getColorLabel(schedule),
        ATTENDEE_LABELS[owner],
        timeLabel,
        privacy,
        getScheduleRecurrenceLabel(schedule),
        origin,
        schedule.locationData?.name,
        schedule.description,
      ]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint={schedule.isExternal ? undefined : '일정을 수정해요'}
      onPress={onEdit}
    >
      <View style={styles.row}>
        <View style={styles.time}>
          <Txt variant="timeMono" tabular>
            {shortTime}
          </Txt>
          {endTime && (
            <Txt variant="timeMono" color={colors.inkMuted} tabular>
              {endTime}
            </Txt>
          )}
        </View>
        <View style={[styles.ribbon, { backgroundColor: meta.dot }]} />
        <View style={styles.text}>
          <Txt variant="titleMd">
            <ColorDot color={schedule.color} />
            {schedule.title}
          </Txt>
          <View style={styles.metaRow}>
            <Txt variant="labelSmStrong" color={meta.text}>
              {ATTENDEE_LABELS[owner]}
            </Txt>
            {privacy && <Icon name="lock" size={13} color={colors.inkMuted} />}
            {details !== '' && (
              <Txt variant="bodySm" color={colors.inkMuted} tabular style={styles.flexShrink}>
                {details}
              </Txt>
            )}
          </View>
          {schedule.locationData?.name && (
            <View style={styles.detail}>
              <Icon name="location_on" size={13} color={colors.inkSoft} />
              <Txt variant="bodySm" color={colors.inkSoft} style={styles.text}>
                {schedule.locationData.name}
              </Txt>
            </View>
          )}
          {schedule.description ? (
            <Txt variant="bodySm" color={colors.inkSoft} numberOfLines={2}>
              {schedule.description}
            </Txt>
          ) : null}
        </View>
      </View>
    </Touchable>
  )
}

function AnniversaryRow({
  anniversary,
  onDelete,
}: {
  anniversary: Anniversary
  onDelete: () => Promise<void>
}) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <Card style={styles.anniversary}>
      <AnniversaryHeader
        title={anniversary.title}
        caption={anniversary.isRecurring ? '기념일 · 매년' : '기념일'}
      >
        <IconButton
          icon={isOpen ? 'close' : 'more_horiz'}
          label={isOpen ? `${anniversary.title} 더보기 닫기` : `${anniversary.title} 더보기`}
          iconSize={17}
          color={colors.onPrimaryTint}
          onPress={() => setIsOpen(!isOpen)}
        />
      </AnniversaryHeader>
      {isOpen && <DeleteButton label="기념일 삭제" onDelete={onDelete} />}
    </Card>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: space.md,
    gap: space.md,
    borderTopWidth: borders.hairline,
    borderTopColor: colors.hairline,
  },
  ribbon: { width: borders.ribbon, alignSelf: 'stretch', borderRadius: radius.full },
  time: { minWidth: 44, paddingTop: 2 },
  text: { flex: 1, gap: space.xs },
  flexShrink: { flexShrink: 1 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  detail: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  anniversary: { padding: space.lg, backgroundColor: colors.primaryTint },
  anniversaryIcon: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.full,
  },
  anniversaryHeader: { flexDirection: 'row', alignItems: 'center', gap: space.md },
})
