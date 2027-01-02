import { ReactNode, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useAnniversaries } from '@/hooks/useAnniversaries'
import { ATTENDEE_OPTIONS } from '@/hooks/scheduleLabels'
import { type EditScope, useScheduleForm } from '@/hooks/useScheduleForm'
import { FormGroup, FormRow, FormTextRow, FormTitleInput, SheetForm } from '../ui/Form'
import { Button, Notice, Segmented, SwitchRow } from '../ui/primitives'
import { Sheet } from '../ui/Sheet'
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
  const [kind, setKind] = useState<EntryKind>('schedule')
  const isEdit = form.editing !== null

  const close = () => {
    form.close()
    anniversaryForm.reset()
    setKind('schedule')
  }

  const switcher = !isEdit && (
    <Segmented label="추가할 항목" options={ENTRY_KINDS} value={kind} onChange={setKind} />
  )

  return (
    <Sheet visible={form.isOpen} onClose={close} title={isEdit ? '일정 수정' : '새로 추가'}>
      {kind === 'schedule' || isEdit ? (
        <ScheduleFields form={form} top={switcher} />
      ) : (
        <AnniversaryFields form={anniversaryForm} initialDay={day} onSaved={close} top={switcher} />
      )}
    </Sheet>
  )
}

function ScheduleFields({ form, top }: Pick<ScheduleSheetProps, 'form'> & { top: ReactNode }) {
  return (
    <SheetForm
      footer={
        <>
          <Notice message={form.error} />
          <Button
            label="저장"
            loading={form.pending === 'save'}
            disabled={!form.title.trim() || form.pending !== null}
            onPress={() => void form.save()}
          />
        </>
      }
    >
      {top}
      {form.canChooseScope && form.canEditSeries && (
        <Segmented
          label="수정할 범위"
          options={EDIT_SCOPES}
          value={form.scope}
          onChange={form.chooseScope}
        />
      )}
      <FormGroup>
        <FormTitleInput
          label="일정 제목"
          maxLength={100}
          value={form.title}
          onChangeText={form.setTitle}
        />
      </FormGroup>
      <FormGroup>
        <SwitchRow label="종일" value={form.isAllDay} onToggle={form.toggleAllDay} />
        <ScheduleRangeFields form={form} />
        {form.canChangeRecurrence && <RecurrenceFields form={form} />}
      </FormGroup>
      <FormGroup>
        <FormRow label="누구 일정">
          <View style={styles.attendee}>
            <Segmented
              label="누구 일정"
              options={ATTENDEE_OPTIONS}
              value={form.attendee}
              onChange={form.setAttendee}
            />
          </View>
        </FormRow>
        {form.canChangePrivacy && (
          <SwitchRow
            label="나만 보기"
            hint="상대에게 숨겨요"
            value={form.isPrivate}
            onToggle={form.togglePrivate}
          />
        )}
      </FormGroup>
      <FormGroup>
        <FormTextRow
          label="장소"
          placeholder="이름 또는 주소"
          value={form.location}
          onChangeText={form.setLocation}
        />
        <FormTextRow
          label="메모"
          placeholder="준비물이나 예약 정보"
          multiline
          value={form.notes}
          onChangeText={form.setNotes}
        />
      </FormGroup>
      {form.canDelete && (
        <DeleteButton
          key={form.scope}
          label={form.canChooseScope ? DELETE_LABELS[form.scope] : '일정 삭제'}
          disabled={form.pending === 'save'}
          onDelete={form.remove}
        />
      )}
    </SheetForm>
  )
}

const styles = StyleSheet.create({
  attendee: { flex: 1, paddingVertical: space.sm },
})
