import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Link } from 'expo-router'
import { addDays, format, formatDistanceToNowStrict, isValid, parseISO } from 'date-fns'
import { ko } from 'date-fns/locale'
import { getDaysTogether, getUpcomingMilestone } from '@/domain/couple/utils/anniversary'
import { doesScheduleOverlapDay } from '@/domain/schedule/utils/scheduleDate'
import { parseLocalDateString } from '@/domain/shared/localDate'
import type { User } from '@/domain/user/entities/User'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import { getScheduleKey, getScheduleShortTime } from '@/hooks/scheduleLabels'
import { useSchedules } from '@/hooks/useSchedules'
import { useMyStatus, useSignOut } from '@/hooks/useSessionActions'
import { STATUS_LABELS, type StatusLabel } from '@/hooks/statusLabels'
import { useOpenCourse } from '../../features/useOpenCourse'
import { useToday } from '../../features/useToday'
import { Icon, IconName } from '../../ui/Icon'
import { Badge, Button, Card, Chip, IconButton, LoadingRow, Notice, Txt } from '../../ui/primitives'
import { ChipRow } from '../../ui/ChipRow'
import { Screen } from '../../ui/Screen'
import { Sheet, useSheetBottomPadding } from '../../ui/Sheet'
import { colors, hitSlopFor, MIN_TOUCH_TARGET, radius, space, typography } from '../../ui/theme'
import { Touchable } from '../../ui/Touchable'

const STATUS_ICONS: Record<StatusLabel, IconName> = {
  카페: 'local_cafe',
  '일하는 중': 'work',
  '이동 중': 'directions_walk',
  '식사 중': 'restaurant',
  '집에서 휴식': 'home',
}

export default function UsScreen() {
  const user = useAuthStore((s) => s.user)
  const couple = useCoupleStore((s) => s.couple)
  const partner = useCoupleStore((s) => s.partner)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)

  if (!user || !couple) return null

  return (
    <>
      <Screen
        header={
          <>
            <View style={styles.names}>
              <View style={styles.monograms} aria-hidden>
                <Monogram name={user.nickname} />
                <Monogram name={partner?.nickname} accent />
              </View>
              <Txt
                variant="headlineMd"
                accessibilityRole="header"
                numberOfLines={1}
                style={styles.shrink}
              >
                {[user.nickname, partner?.nickname].filter(Boolean).join(' · ')}
              </Txt>
            </View>
            <IconButton
              icon="settings"
              label="설정"
              size={36}
              iconSize={17}
              onPress={() => setIsSettingsOpen(true)}
              style={styles.settings}
            />
          </>
        }
      >
        <DaysTogetherCard connectionDate={couple.connectionDate} />
        <StatusCard partner={partner} />
        <TodayCard />
        <PlannerCard />
      </Screen>
      <SettingsSheet visible={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
    </>
  )
}

function Monogram({ name, accent }: { name?: string; accent?: boolean }) {
  return (
    <View style={[styles.monogram, accent && styles.monogramAccent]}>
      <Txt variant="labelSm" color={accent ? colors.onPrimaryTint : colors.ink}>
        {name?.[0] ?? '?'}
      </Txt>
    </View>
  )
}

function DaysTogetherCard({ connectionDate }: { connectionDate?: string }) {
  const today = useToday()
  const since = parseLocalDateString(connectionDate ?? '')
  if (!connectionDate || !since) {
    return (
      <Card>
        <Txt color={colors.inkSoft}>만난 날이 아직 등록되지 않았어요</Txt>
      </Card>
    )
  }
  const upcoming = getUpcomingMilestone(connectionDate, today)
  return (
    <Card style={styles.daysCard}>
      <View style={styles.daysText}>
        <Txt variant="labelSm" color={colors.inkSoft}>
          우리가 만난 지
        </Txt>
        <Txt variant="displayLg" tabular>
          D+{getDaysTogether(connectionDate, today)}
        </Txt>
        <Txt variant="bodySm" color={colors.inkSoft} tabular>
          {format(since, 'yyyy년 M월 d일')}부터
        </Txt>
      </View>
      {upcoming && (
        <Badge
          icon="favorite_fill"
          label={`${upcoming.label} · D-${upcoming.remainingDays || 'DAY'}`}
          background={colors.primaryTint}
          color={colors.onPrimaryTint}
          style={styles.milestone}
        />
      )}
    </Card>
  )
}

function StatusCard({ partner }: { partner: User | null }) {
  const { status, pendingStatus, error, updateStatus } = useMyStatus()
  const updatedAt = partner && parseISO(partner.statusUpdatedAt)
  return (
    <Card>
      <Txt>
        {partner ? (
          <>
            <Txt variant="labelLg">{partner.nickname}</Txt> · {partner.statusMessage}
            {updatedAt && isValid(updatedAt) && (
              <Txt color={colors.inkSoft} tabular>
                {` · ${formatDistanceToNowStrict(updatedAt, { locale: ko, addSuffix: true })}`}
              </Txt>
            )}
          </>
        ) : (
          '상대방 정보를 불러오지 못했어요'
        )}
      </Txt>
      <Notice message={error} />
      <ChipRow accessibilityLabel="내 상태 선택">
        {STATUS_LABELS.map((label) => {
          const selected = status === label
          return (
            <Chip
              key={label}
              label={label}
              icon={STATUS_ICONS[label]}
              kind={selected ? 'tint' : 'track'}
              textVariant="labelSm"
              selected={selected}
              loading={pendingStatus === label}
              disabled={pendingStatus !== null}
              onPress={() => void updateStatus(label)}
              style={styles.status}
            />
          )
        })}
      </ChipRow>
    </Card>
  )
}

function TodayCard() {
  const today = useToday()
  const { schedules, error, isLoaded, retry } = useSchedules({
    start: today,
    end: addDays(today, 1),
  })
  const todays = schedules.filter((schedule) => doesScheduleOverlapDay(schedule, today))

  return (
    <Card>
      <View style={styles.cardHeader}>
        <Txt variant="titleMd" accessibilityRole="header">
          오늘의 일정
        </Txt>
        <Link href="/" asChild>
          <Touchable accessibilityRole="link" hitSlop={hitSlopFor(MIN_TOUCH_TARGET, typography.labelMd.lineHeight)}>
            <Txt variant="labelMd" color={colors.inkSoft}>
              캘린더 보기 →
            </Txt>
          </Touchable>
        </Link>
      </View>
      <Notice message={error} onRetry={retry} />
      {!isLoaded && todays.length === 0 && <LoadingRow label="일정을 불러오고 있어요" />}
      {isLoaded && !error && todays.length === 0 && (
        <Txt variant="bodySm" color={colors.inkSoft}>
          오늘은 등록된 일정이 없어요
        </Txt>
      )}
      {todays.length > 0 && (
        <View>
          {todays.map((schedule, index) => (
            <View
              key={getScheduleKey(schedule)}
              style={[
                styles.todayRow,
                index === 0 ? styles.firstRow : styles.divided,
                index === todays.length - 1 && styles.lastRow,
              ]}
            >
              <Txt variant="labelMd" color={colors.inkSoft} tabular style={styles.time}>
                {getScheduleShortTime(schedule, today)}
              </Txt>
              <View style={styles.todayText}>
                <Txt variant="titleMd">{schedule.title}</Txt>
                {schedule.locationData?.name && (
                  <Txt variant="bodySm" color={colors.inkSoft}>
                    {schedule.locationData.name}
                  </Txt>
                )}
              </View>
            </View>
          ))}
        </View>
      )}
    </Card>
  )
}

function PlannerCard() {
  const openCourse = useOpenCourse()
  return (
    <Card style={styles.planner}>
      <View style={styles.plannerTitle}>
        <Icon name="explore" size={20} color={colors.onCharcoal} />
        <Txt variant="titleLg" color={colors.onCharcoal} style={styles.shrink}>
          오늘 빈 시간에 맞춘 데이트 코스
        </Txt>
      </View>
      <Txt variant="bodySm" color={colors.onCharcoal} style={styles.plannerText}>
        기존 일정과 저장한 장소를 반영해 실제 장소를 찾아요
      </Txt>
      <Button
        kind="outline"
        label="코스 추천받기"
        onPress={() => openCourse(new Date())}
      />
    </Card>
  )
}

function SettingsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const paddingBottom = useSheetBottomPadding()
  const { signingOut, error, signOut } = useSignOut()
  return (
    <Sheet visible={visible} onClose={onClose} title="설정">
      <View style={[styles.settingsContent, { paddingBottom }]}>
        <Notice message={error} />
        <Button
          kind="outline"
          label="로그아웃"
          loading={signingOut}
          onPress={() => void signOut()}
        />
      </View>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  names: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  monograms: { flexDirection: 'row' },
  monogram: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.full,
  },
  monogramAccent: {
    marginLeft: -space.sm,
    backgroundColor: colors.primaryTint,
    borderColor: colors.primary,
  },
  settings: { backgroundColor: colors.track, borderRadius: radius.full },
  settingsContent: { gap: space.lg, padding: space.xl },
  daysCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  daysText: { flexShrink: 1, gap: space.xs },
  milestone: { alignSelf: 'center' },
  status: { paddingHorizontal: space.md },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  todayRow: { flexDirection: 'row', gap: space.md, paddingVertical: space.sm },
  firstRow: { paddingTop: 0 },
  lastRow: { paddingBottom: 0 },
  divided: { borderTopWidth: 1, borderTopColor: colors.hairline },
  time: { width: 48, lineHeight: 22 },
  todayText: { flex: 1, gap: 2 },
  planner: { backgroundColor: colors.charcoal, borderColor: colors.charcoal },
  plannerTitle: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  plannerText: { opacity: 0.8 },
})
