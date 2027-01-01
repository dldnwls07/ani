import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useAnniversaries } from '@/hooks/useAnniversaries'
import { ATTENDEE_OPTIONS } from '@/hooks/scheduleLabels'
import { type EditScope, useScheduleForm } from '@/hooks/useScheduleForm'
import { Button, Field, Notice, Segmented, SwitchRow, Txt } from '../ui/primitives'
import { Sheet, useSheetBottomPadding } from '../ui/Sheet'
import { space } from '../ui/theme'
import { AnniversaryFields } from './AnniversaryFields'
import { DeleteButton } from './DeleteButton'
import { RecurrenceFields } from './RecurrenceFields'
import { ScheduleRangeFields } from './ScheduleRangeFields'

type EntryKind = 'schedule' | 'anniversary'
const ENTRY_KINDS: { value: EntryKind; label: string }[] = [
  { value: 'schedule', label: '일정' },
  { value: 'anniversary', label: '기념일' },
]

const EDIT_SCOPES: { value: EditScope; label: string }[] = [
  { value: 'occurrence', label: '이 일정만' },
  { value: 'series', label: '모든 반복' },
]

const DELETE_LABELS = { occurrence: '이 일정만 삭제', series: '모든 반복 삭제' } as const

interface ScheduleSheetProps {
  form: ReturnType<typeof useScheduleForm>
  anniversaryForm: ReturnType<typeof useAnniversaries>['form']
  /** The day a new entry starts on. */
  day: Date
}

export function ScheduleSheet({ form, anniversaryForm, day }: ScheduleSheetProps) {
  const paddingBottom = useSheetBottomPadding()
  const [kind, setKind] = useState<EntryKind>('schedule')
  const isEdit = form.editing !== null

  const close = () => {
    form.close()
    anniversaryForm.reset()
    setKind('schedule')
  }

  return (
    <Sheet visible={form.isOpen} onClose={close} title={isEdit ? '일정 수정' : '새로 추가'}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.content, { paddingBottom }]}
      >
        {!isEdit && (
          <Segmented label="추가할 항목" options={ENTRY_KINDS} value={kind} onChange={setKind} />
        )}
        {kind === 'schedule' || isEdit ? (
          <ScheduleFields form={form} />
        ) : (
          <AnniversaryFields form={anniversaryForm} initialDay={day} onSaved={close} />
        )}
      </ScrollView>
    </Sheet>
  )
}

function ScheduleFields({ form }: Pick<ScheduleSheetProps, 'form'>) {
  return (
    <>
      <Notice message={form.error} />
      {form.canChooseScope && form.canEditSeries && (
        <Segmented
          label="수정할 범위"
          options={EDIT_SCOPES}
          value={form.scope}
          onChange={form.chooseScope}
        />
      )}
      <Field
        label="제목"
        placeholder="예: 성수동 저녁 식사"
        maxLength={100}
        value={form.title}
        onChangeText={form.setTitle}
      />
      <SwitchRow label="종일" value={form.isAllDay} onToggle={form.toggleAllDay} />
      <ScheduleRangeFields form={form} />
      {form.canChangeRecurrence && <RecurrenceFields form={form} />}
      <View style={styles.attendee}>
        <Txt variant="labelMd">누구 일정</Txt>
        <Segmented
          label="누구 일정"
          options={ATTENDEE_OPTIONS}
          value={form.attendee}
          onChange={form.setAttendee}
        />
      </View>
      <Field
        label="장소"
        icon="location_on"
        placeholder="장소 이름 또는 주소"
        value={form.location}
        onChangeText={form.setLocation}
      />
      <Field
        label="메모"
        placeholder="준비물이나 예약 정보"
        multiline
        value={form.notes}
        onChangeText={form.setNotes}
      />
      {form.canChangePrivacy && (
        <SwitchRow
          label="나만 보기 (상대에게 숨김)"
          value={form.isPrivate}
          onToggle={form.togglePrivate}
        />
      )}
      <View style={styles.actions}>
        <Button
          label="일정 저장"
          loading={form.pending === 'save'}
          disabled={!form.title.trim() || form.pending !== null}
          onPress={() => void form.save()}
        />
        {form.canDelete && (
          <DeleteButton
            key={form.scope}
            label={form.canChooseScope ? DELETE_LABELS[form.scope] : '일정 삭제'}
            disabled={form.pending === 'save'}
            onDelete={form.remove}
          />
        )}
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  content: { gap: space.lg, padding: space.xl },
  attendee: { gap: space.sm },
  actions: { gap: space.sm },
})
