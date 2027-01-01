import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import type { Anniversary } from '@/domain/couple/entities/Anniversary'
import type { Schedule } from '@/domain/schedule/entities/Schedule'
import {
  getScheduleKey,
  getScheduleOwner,
  getScheduleOwnerLabel,
  getScheduleRecurrenceLabel,
  getScheduleShortTime,
  getScheduleTimeLabel,
} from '@/hooks/scheduleLabels'
import { Icon } from '../ui/Icon'
import { Card, IconButton, Txt } from '../ui/primitives'
import { colors, ownerColors, radius, space } from '../ui/theme'
import { DeleteButton } from './DeleteButton'

interface AgendaDayProps {
  day: Date
  schedules: Schedule[]
  anniversaries: Anniversary[]
  milestones?: string[]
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
      <View style={styles.anniversaryHeader}>
        <View style={styles.anniversaryIcon}>
          <Icon name="favorite_fill" size={16} color={colors.primary} />
        </View>
        <View style={styles.text}>
          <Txt variant="titleMd" color={colors.onPrimaryTint}>
            {title}
          </Txt>
          <Txt variant="bodySm" color={colors.onPrimaryTint}>
            함께한 기념일
          </Txt>
        </View>
      </View>
    </Card>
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
  const isPrivate = schedule.scheduleType !== 'SHARED'
  const recurrence = getScheduleRecurrenceLabel(schedule)
  return (
    <Card style={styles.row}>
      <Txt variant="labelMd" color={colors.inkSoft} tabular style={styles.time}>
        {getScheduleShortTime(schedule, day)}
      </Txt>
      <View style={styles.text}>
        <Txt variant="titleMd">{schedule.title}</Txt>
        <View style={styles.detail}>
          {isPrivate ? (
            <Icon name="lock" size={13} color={colors.inkSoft} />
          ) : (
            <View style={[styles.ownerDot, { backgroundColor: ownerColors[getScheduleOwner(schedule, userId)] }]} />
          )}
          <Txt variant="bodySm" color={colors.inkSoft} tabular style={styles.text}>
            {`${getScheduleTimeLabel(schedule, day)} · ${getScheduleOwnerLabel(schedule, userId)}`}
          </Txt>
        </View>
        {recurrence && (
          <Txt variant="bodySm" color={colors.inkSoft}>
            {recurrence}
          </Txt>
        )}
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
      <IconButton
        icon="more_horiz"
        label={`${schedule.title} 수정 및 더보기`}
        iconSize={17}
        color={colors.inkSoft}
        onPress={onEdit}
        style={styles.more}
      />
    </Card>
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
      <View style={styles.anniversaryHeader}>
        <View style={styles.anniversaryIcon}>
          <Icon name="favorite_fill" size={16} color={colors.primary} />
        </View>
        <View style={styles.text}>
          <Txt variant="titleMd" color={colors.onPrimaryTint}>
            {anniversary.title}
          </Txt>
          <Txt variant="bodySm" color={colors.onPrimaryTint}>
            {anniversary.isRecurring ? '기념일 · 매년' : '기념일'}
          </Txt>
        </View>
        <IconButton
          icon={isOpen ? 'close' : 'more_horiz'}
          label={isOpen ? `${anniversary.title} 더보기 닫기` : `${anniversary.title} 더보기`}
          iconSize={17}
          color={colors.onPrimaryTint}
          onPress={() => setIsOpen(!isOpen)}
        />
      </View>
      {isOpen && <DeleteButton label="기념일 삭제" onDelete={onDelete} />}
    </Card>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', padding: space.lg },
  time: { width: 48, lineHeight: 22 },
  text: { flex: 1, gap: space.xs },
  detail: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  ownerDot: { width: 7, height: 7, borderRadius: radius.full },
  more: { alignSelf: 'center' },
  anniversary: { padding: space.lg, backgroundColor: colors.primaryTint },
  anniversaryIcon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.full,
  },
  anniversaryHeader: { flexDirection: 'row', alignItems: 'center', gap: space.md },
})
