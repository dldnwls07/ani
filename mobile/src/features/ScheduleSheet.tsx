import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useScheduleForm } from '@/hooks/useScheduleForm'
import { Badge, Button, Field, Notice, Txt } from '../ui/primitives'
import { Sheet, useSheetBottomPadding } from '../ui/Sheet'
import { colors, radius, space } from '../ui/theme'
import { TimeFields } from './TimeFields'

interface ScheduleSheetProps {
  form: ReturnType<typeof useScheduleForm>
  /** Present only when the signed-in user may delete the schedule being edited. */
  onDelete?: () => Promise<boolean>
}

export function ScheduleSheet({ form, onDelete }: ScheduleSheetProps) {
  const paddingBottom = useSheetBottomPadding()
  const isEdit = form.editing !== null

  return (
    <Sheet visible={form.isOpen} onClose={form.close} title={isEdit ? '일정 수정' : '일정 추가'}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.content, { paddingBottom }]}
      >
        <Badge
          icon="calendar_today"
          label={format(form.date, 'M월 d일 EEEE', { locale: ko })}
          background={colors.primaryTint}
          color={colors.onPrimaryTint}
          style={styles.date}
        />
        <Notice message={form.error} />
        <Field
          label="제목"
          placeholder="예: 성수동 저녁 식사"
          value={form.title}
          onChangeText={form.setTitle}
        />
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel="종일"
          accessibilityState={{ checked: form.isAllDay }}
          onPress={form.toggleAllDay}
          style={styles.allDay}
        >
          <Txt variant="labelMd">종일</Txt>
          <View style={[styles.track, form.isAllDay && styles.trackOn]}>
            <View style={[styles.thumb, form.isAllDay && styles.thumbOn]} />
          </View>
        </Pressable>
        {!form.isAllDay && (
          <TimeFields
            startTime={form.startTime}
            endTime={form.endTime}
            onStartChange={form.setStartTime}
            onEndChange={form.setEndTime}
          />
        )}
        <Field
          label="장소"
          icon="location_on"
          placeholder="장소 이름 또는 주소"
          value={form.location}
          onChangeText={form.setLocation}
        />
        <View style={styles.actions}>
          <Button
            label="일정 저장"
            loading={form.saving}
            disabled={!form.title.trim()}
            onPress={() => void form.save()}
          />
          {isEdit && onDelete && (
            <DeleteButton
              key={form.editing?.id}
              onDelete={async () => {
                await onDelete()
                form.close()
              }}
            />
          )}
        </View>
      </ScrollView>
    </Sheet>
  )
}

/** Asks for a second tap instead of a system dialog. */
function DeleteButton({ onDelete }: { onDelete: () => Promise<void> }) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)

  if (!confirming) {
    return <Button kind="outline" label="일정 삭제" onPress={() => setConfirming(true)} />
  }
  return (
    <View style={styles.confirm}>
      <Button
        kind="outline"
        label="취소"
        style={styles.confirmButton}
        onPress={() => setConfirming(false)}
      />
      <Button
        kind="charcoal"
        label="삭제할게요"
        loading={deleting}
        style={styles.confirmButton}
        onPress={() => {
          setDeleting(true)
          void onDelete()
        }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  content: { gap: space.lg, padding: space.xl },
  date: { borderWidth: 1, borderColor: colors.primary },
  allDay: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.md,
  },
  track: {
    width: 44,
    height: 24,
    padding: 1,
    backgroundColor: colors.track,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.full,
  },
  trackOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  thumb: {
    width: 20,
    height: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.full,
  },
  thumbOn: { transform: [{ translateX: 20 }] },
  actions: { gap: space.sm, paddingTop: space.sm },
  confirm: { flexDirection: 'row', gap: space.sm },
  confirmButton: { flex: 1 },
})
