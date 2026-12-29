import { useState } from 'react'
import { useAnniversaries } from '@/hooks/useAnniversaries'
import { Button, Field, Notice, SwitchRow } from '../ui/primitives'
import { DateField } from './ScheduleRangeFields'

interface AnniversaryFieldsProps {
  form: ReturnType<typeof useAnniversaries>['form']
  initialDay: Date
  onSaved: () => void
}

export function AnniversaryFields({ form, initialDay, onSaved }: AnniversaryFieldsProps) {
  const [day, setDay] = useState(initialDay)

  return (
    <>
      <Notice message={form.error} />
      <Field
        label="이름"
        placeholder="예: 생일, 첫 여행"
        maxLength={100}
        value={form.title}
        onChangeText={form.setTitle}
      />
      <DateField label="날짜" value={day} onChange={setDay} />
      <SwitchRow label="매년 반복" value={form.isRecurring} onToggle={form.toggleRecurring} />
      <Button
        label="기념일 저장"
        loading={form.saving}
        disabled={!form.title.trim()}
        onPress={() => void form.add(day).then((saved) => saved && onSaved())}
      />
    </>
  )
}
