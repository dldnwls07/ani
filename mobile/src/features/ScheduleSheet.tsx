import { ReactNode, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ATTENDEE_OPTIONS, EDIT_SCOPE_OPTIONS, getDeleteLabel } from '@/hooks/scheduleLabels'
import { useAnniversaryForm } from '@/hooks/useAnniversaryForm'
import type { ScheduleForm } from '@/hooks/useScheduleForm'
import { FormGroup, FormRow, FormTextRow, FormTitleInput, SheetForm } from '../ui/Form'
import { Button, Notice, Segmented, SwitchRow } from '../ui/primitives'
import { Sheet } from '../ui/Sheet'
import { space } from '../ui/theme'
import { AnniversaryFields } from './AnniversaryFields'
import { ColorFields } from './ColorFields'
import { DeleteButton } from './DeleteButton'
import { RecurrenceFields } from './RecurrenceFields'
import { ReminderFields } from './ReminderFields'
import { ScheduleRangeFields } from './ScheduleRangeFields'

type EntryKind = 'schedule' | 'anniversary'
const ENTRY_KINDS: { value: EntryKind; label: string }[] = [
  { value: 'schedule', label: '일정' },
  { value: 'anniversary', label: '기념일' },
]

interface ScheduleSheetProps {
  form: ScheduleForm
  /** The day a new entry starts on. */
  day: Date
  onAnniversarySaved: () => void
}

export function ScheduleSheet({ form, day, onAnniversarySaved }: ScheduleSheetProps) {
  const [kind, setKind] = useState<EntryKind>('schedule')
  const isEdit = form.editing !== null

  const anniversary = useAnniversaryForm({
    initialDay: day,
    onSaved: onAnniversarySaved,
    onDone: () => close(),
  })

  const close = () => {
    form.close()
    anniversary.reset()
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
        <AnniversaryFields form={anniversary} top={switcher} />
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
            disabled={!form.canSave}
            onPress={() => void form.save()}
          />
        </>
      }
    >
      {top}
      {form.canChooseScope && form.canEditSeries && (
        <Segmented
          label="수정할 범위"
          options={EDIT_SCOPE_OPTIONS}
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
        <SwitchRow label="종일" value={form.times.isAllDay} onToggle={form.times.toggleAllDay} />
        <ScheduleRangeFields times={form.times} />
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
        <FormTextRow label="장소" value={form.location} onChangeText={form.setLocation} />
      </FormGroup>
      <MoreFields form={form} />
      {form.canDelete && (
        <DeleteButton
          key={form.scope}
          label={getDeleteLabel(form.canChooseScope ? form.scope : null)}
          disabled={form.pending === 'save'}
          onDelete={form.remove}
        />
      )}
    </SheetForm>
  )
}

/** What few schedules need. The button names what it opens. */
function MoreFields({ form }: Pick<ScheduleSheetProps, 'form'>) {
  if (!form.showsMore) {
    const names = [form.repeat && '반복', form.reminder && '알림', form.canChangePrivacy && '나만 보기', '색', '메모']
    return (
      <Button
        small
        kind="soft"
        icon="add"
        label={names.filter(Boolean).join(' · ')}
        onPress={form.showMore}
        style={styles.more}
      />
    )
  }
  return (
    <FormGroup>
      {form.repeat && <RecurrenceFields repeat={form.repeat} />}
      {form.reminder && <ReminderFields reminder={form.reminder} />}
      {form.canChangePrivacy && (
        <SwitchRow
          label="나만 보기"
          hint="상대에게는 빈 시간으로 보여요"
          value={form.isPrivate}
          onToggle={form.togglePrivate}
        />
      )}
      <ColorFields form={form} />
      <FormTextRow label="메모" multiline value={form.notes} onChangeText={form.setNotes} />
    </FormGroup>
  )
}

const styles = StyleSheet.create({
  attendee: { flex: 1, paddingVertical: space.sm },
  more: { alignSelf: 'flex-start' },
})
