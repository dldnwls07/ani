import { useEffect, useMemo, useRef, useState } from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker'
import { endOfDay, format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { formatLocalDate, parseLocalDateString } from '@/domain/shared/localDate'
import { Icon } from './Icon'
import { Button, Txt } from './primitives'
import { Sheet, useSheetBottomPadding } from './Sheet'
import { colors, radius, space } from './theme'
import { Touchable } from './Touchable'

interface DatePickerFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  onOpen?: () => void
  disabled?: boolean
  minimumDate?: Date
  maximumDate?: Date
}

interface IosDatePickerProps {
  value: string
  minimumDate?: Date
  maximumDate?: Date
  onConfirm: (value: string) => void
}

function toDateValue(value: string, fallback: Date): Date {
  return parseLocalDateString(value) ?? fallback
}

/** Stable end-of-today reference so frequent parent renders do not churn native picker props. */
export function useTodayEnd(): Date {
  const todayKey = formatLocalDate(new Date())
  return useMemo(() => endOfDay(parseLocalDateString(todayKey)!), [todayKey])
}

export function IosDatePicker({
  value,
  minimumDate,
  maximumDate,
  onConfirm,
}: IosDatePickerProps) {
  const [draftDate, setDraftDate] = useState<Date>(() => toDateValue(value, maximumDate ?? new Date()))
  const bottomPadding = useSheetBottomPadding(space.lg)

  const handleIosChange = (_event: DateTimePickerEvent, selected?: Date) => {
    if (selected) {
      setDraftDate(selected)
    }
  }

  return (
    <>
      <View style={styles.pickerWrap}>
        <DateTimePicker
          value={draftDate}
          mode="date"
          display="spinner"
          locale="ko-KR"
          themeVariant="light"
          textColor={colors.ink}
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onChange={handleIosChange}
          style={styles.iosPicker}
        />
      </View>
      <View style={[styles.footer, { paddingBottom: bottomPadding }]}>
        <Button
          kind="charcoal"
          label="확인"
          onPress={() => onConfirm(formatLocalDate(draftDate))}
          style={styles.grow}
        />
      </View>
    </>
  )
}

export function DatePickerField({
  label,
  value,
  onChange,
  onOpen,
  disabled,
  minimumDate,
  maximumDate,
}: DatePickerFieldProps) {
  const [open, setOpen] = useState(false)
  const androidOpenedRef = useRef(false)

  useEffect(() => {
    return () => {
      if (Platform.OS === 'android' && androidOpenedRef.current) {
        androidOpenedRef.current = false
        void DateTimePickerAndroid.dismiss('date')
      }
    }
  }, [])

  const parsed = parseLocalDateString(value)
  const displayText = parsed ? format(parsed, 'yyyy년 M월 d일', { locale: ko }) : ''

  const handleOpen = () => {
    if (onOpen) {
      onOpen()
      return
    }
    if (Platform.OS === 'android') {
      androidOpenedRef.current = true
      DateTimePickerAndroid.open({
        value: toDateValue(value, maximumDate ?? new Date()),
        mode: 'date',
        display: 'spinner',
        minimumDate,
        maximumDate,
        onChange: (event: DateTimePickerEvent, selected?: Date) => {
          androidOpenedRef.current = false
          if (event.type === 'set' && selected) {
            onChange(formatLocalDate(selected))
          }
        },
      })
      return
    }
    setOpen(true)
  }

  return (
    <View style={styles.field}>
      <Txt variant="labelMd">{label}</Txt>
      <View style={styles.controlRow}>
        <Touchable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityValue={{ text: displayText || '선택 안 함' }}
          disabled={disabled}
          onPress={handleOpen}
          style={styles.trigger}
        >
          <Icon name="calendar_today" size={16} color={colors.inkSoft} />
          <Txt
            variant="bodyMd"
            color={displayText ? colors.ink : colors.inkMuted}
            tabular
            style={styles.valueText}
          >
            {displayText}
          </Txt>
        </Touchable>
      </View>

      {Platform.OS === 'ios' && !onOpen && (
        <Sheet visible={open} onClose={() => setOpen(false)} title={label}>
          {open && (
            <IosDatePicker
              value={value}
              minimumDate={minimumDate}
              maximumDate={maximumDate}
              onConfirm={(next) => {
                onChange(next)
                setOpen(false)
              }}
            />
          )}
        </Sheet>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  controlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.md,
    paddingRight: space.xs,
  },
  trigger: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingLeft: space.lg,
    paddingRight: space.md,
  },
  valueText: { flex: 1 },
  pickerWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space.md,
    backgroundColor: colors.surface,
  },
  iosPicker: {
    width: '100%',
    height: 216,
  },
  footer: {
    flexDirection: 'row',
    gap: space.md,
    paddingHorizontal: space.xl,
    paddingTop: space.lg,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  grow: { flex: 1 },
})
