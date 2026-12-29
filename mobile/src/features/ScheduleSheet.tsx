import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useAnniversaries } from '@/hooks/useAnniversaries'
import { useScheduleForm } from '@/hooks/useScheduleForm'
import { Button, Field, Notice, Segmented, SwitchRow } from '../ui/primitives'
import { Sheet, useSheetBottomPadding } from '../ui/Sheet'
import { space } from '../ui/theme'
import { AnniversaryFields } from './AnniversaryFields'
import { DeleteButton } from './DeleteButton'
import { ScheduleRangeFields } from './ScheduleRangeFields'

type EntryKind = 'schedule' | 'anniversary'
const ENTRY_KINDS: { value: EntryKind; label: string }[] = [
  { value: 'schedule', label: '일정' },
  { value: 'anniversary', label: '기념일' },
]

interface ScheduleSheetProps {
  form: ReturnType<typeof useScheduleForm>
  anniversaryForm: ReturnType<typeof useAnniversaries>['form']
  /** The day a new entry starts on. */
  day: Date
  /** Present only when the signed-in user may delete the schedule being edited. */
  onDelete?: () => Promise<boolean>
}

export function ScheduleSheet({ form, anniversaryForm, day, onDelete }: ScheduleSheetProps) {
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
          <ScheduleFields form={form} onDelete={onDelete} />
        ) : (
          <AnniversaryFields form={anniversaryForm} initialDay={day} onSaved={close} />
        )}
      </ScrollView>
    </Sheet>
  )
}

function ScheduleFields({ form, onDelete }: Pick<ScheduleSheetProps, 'form' | 'onDelete'>) {
  return (
    <>
      <Notice message={form.error} />
      <Field
        label="제목"
        placeholder="예: 성수동 저녁 식사"
        maxLength={100}
        value={form.title}
        onChangeText={form.setTitle}
      />
      <SwitchRow label="종일" value={form.isAllDay} onToggle={form.toggleAllDay} />
      <ScheduleRangeFields form={form} />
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
          loading={form.saving}
          disabled={!form.title.trim()}
          onPress={() => void form.save()}
        />
        {form.editing && onDelete && (
          <DeleteButton
            key={form.editing.id}
            label="일정 삭제"
            onDelete={async () => {
              await onDelete()
              form.close()
            }}
          />
        )}
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  content: { gap: space.lg, padding: space.xl },
  actions: { gap: space.sm },
})
