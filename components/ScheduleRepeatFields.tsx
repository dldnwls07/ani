'use client'

import { getRecurrenceLabel, RECURRENCE_OPTIONS } from '@/hooks/recurrenceLabels'
import { ATTENDEE_OPTIONS, EDIT_SCOPE_OPTIONS } from '@/hooks/scheduleLabels'
import type { ScheduleForm } from '@/hooks/useScheduleForm'

const FIELD_CLASS =
  'w-full px-3 py-3 bg-gray-50 rounded-xl border border-gray-100 text-sm font-bold text-gray-700 outline-none'

function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T | null
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 p-1 mb-4 bg-gray-50 rounded-xl">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`flex-1 py-2 rounded-lg text-sm font-bold ${
            option.value === value ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-500'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function EditScopeChoice({ form }: { form: ScheduleForm }) {
  if (!form.canChooseScope || !form.canEditSeries) return null
  return (
    <Choices
      label="수정할 범위"
      options={EDIT_SCOPE_OPTIONS}
      value={form.scope}
      onChange={form.chooseScope}
    />
  )
}

/** How often a schedule repeats and who it is for. */
export function ScheduleRepeatFields({ form }: { form: ScheduleForm }) {
  const { repeat } = form
  const current = getRecurrenceLabel(repeat?.rule ?? null)
  const isKnown = RECURRENCE_OPTIONS.some(({ label }) => label === current)

  return (
    <>
      {repeat && (
        <div className="flex gap-3 mb-4 text-[10px] font-bold text-gray-400">
          <label className="flex-1">
            <span className="block mb-1.5 px-1">반복</span>
            <select
              value={current}
              onChange={(e) => {
                const option = RECURRENCE_OPTIONS.find(({ label }) => label === e.target.value)
                if (!option) return
                const { frequency, interval } = option
                repeat.setRule(
                  frequency && { frequency, interval, until: repeat.rule?.until ?? null }
                )
              }}
              className={FIELD_CLASS}
            >
              {!isKnown && <option value={current}>{current}</option>}
              {RECURRENCE_OPTIONS.map(({ label }) => (
                <option key={label} value={label}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {repeat.rule && (
            <label className="flex-1">
              <span className="block mb-1.5 px-1">반복 종료일 (선택)</span>
              <input
                type="date"
                value={repeat.rule.until ?? ''}
                onChange={(e) =>
                  repeat.rule && repeat.setRule({ ...repeat.rule, until: e.target.value || null })
                }
                className={FIELD_CLASS}
              />
            </label>
          )}
        </div>
      )}
      <span className="block mb-1.5 px-1 text-[10px] font-bold text-gray-400">누구 일정</span>
      <Choices
        label="누구 일정"
        options={ATTENDEE_OPTIONS}
        value={form.attendee}
        onChange={form.setAttendee}
      />
    </>
  )
}
