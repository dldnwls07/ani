import { ReactNode, useState } from 'react'
import { useAnniversaries } from '@/hooks/useAnniversaries'
import { FormGroup, FormTitleInput, SheetForm } from '../ui/Form'
import { Button, Notice, SwitchRow } from '../ui/primitives'
import { DateField } from './ScheduleRangeFields'

interface AnniversaryFieldsProps {
  form: ReturnType<typeof useAnniversaries>['form']
  initialDay: Date
  onSaved: () => void
  /** Shown above the fields. */
  top?: ReactNode
}

export function AnniversaryFields({ form, initialDay, onSaved, top }: AnniversaryFieldsProps) {
  const [day, setDay] = useState(initialDay)

  return (
    <SheetForm
      footer={
        <>
          <Notice message={form.error} />
          <Button
            label="저장"
            loading={form.saving}
            disabled={!form.title.trim()}
            onPress={() => void form.add(day).then((saved) => saved && onSaved())}
          />
        </>
      }
    >
      {top}
      <FormGroup>
        <FormTitleInput
          label="기념일 이름"
          maxLength={100}
          value={form.title}
          onChangeText={form.setTitle}
        />
      </FormGroup>
      <FormGroup>
        <DateField label="날짜" value={day} onChange={setDay} />
        <SwitchRow label="매년 반복" value={form.isRecurring} onToggle={form.toggleRecurring} />
      </FormGroup>
    </SheetForm>
  )
}
