import { ReactNode } from 'react'
import type { AnniversaryForm } from '@/hooks/useAnniversaryForm'
import { FormGroup, FormTitleInput, SheetForm } from '../ui/Form'
import { Button, Notice, SwitchRow } from '../ui/primitives'
import { DateField } from './ScheduleRangeFields'

interface AnniversaryFieldsProps {
  form: AnniversaryForm
  /** Shown above the fields. */
  top?: ReactNode
}

export function AnniversaryFields({ form, top }: AnniversaryFieldsProps) {
  return (
    <SheetForm
      footer={
        <>
          <Notice message={form.error} />
          <Button
            label="저장"
            loading={form.saving}
            disabled={!form.canSave}
            onPress={() => void form.save()}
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
        <DateField label="날짜" value={form.day} onChange={form.setDay} />
        <SwitchRow label="매년 반복" value={form.isRecurring} onToggle={form.toggleRecurring} />
      </FormGroup>
    </SheetForm>
  )
}
