import { useState } from 'react'
import { Platform, Pressable, StyleSheet, View } from 'react-native'
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { parseLocalDateString } from '@/domain/shared/localDate'
import { Icon } from './Icon'
import { Button, Field, IconButton, Txt } from './primitives'
import { Sheet, useSheetBottomPadding } from './Sheet'
import { colors, radius, space } from './theme'

interface DatePickerFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  optional?: boolean
  minimumDate?: Date
  maximumDate?: Date
}

function toDateValue(value: string, fallback: Date): Date {
  return parseLocalDateString(value) ?? fallback
}

function formatIsoDate(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

export function DatePickerField({
  label,
  value,
  onChange,
  placeholder = '날짜를 선택해 주세요',
  optional = false,
  minimumDate,
  maximumDate,
}: DatePickerFieldProps) {
  const [open, setOpen] = useState(false)
  const [draftDate, setDraftDate] = useState<Date>(() => toDateValue(value, maximumDate ?? new Date()))
  const bottomPadding = useSheetBottomPadding(space.lg)

  if (Platform.OS === 'web') {
    return (
      <Field
        label={label}
        icon="calendar_today"
        placeholder="2025-01-01"
        maxLength={10}
        value={value}
        onChangeText={onChange}
      />
    )
  }

  const parsed = parseLocalDateString(value)
  const displayText = parsed ? format(parsed, 'yyyy년 M월 d일', { locale: ko }) : ''

  const handleOpen = () => {
    const initial = toDateValue(value, maximumDate ?? new Date())
    setDraftDate(initial)
    setOpen(true)
  }

  const handleAndroidChange = (event: DateTimePickerEvent, selected?: Date) => {
    setOpen(false)
    if (event.type === 'set' && selected) {
      onChange(formatIsoDate(selected))
    }
  }

  const handleIosChange = (_event: DateTimePickerEvent, selected?: Date) => {
    if (selected) {
      setDraftDate(selected)
    }
  }

  const handleConfirm = () => {
    onChange(formatIsoDate(draftDate))
    setOpen(false)
  }

  const handleClear = () => {
    onChange('')
    setOpen(false)
  }

  return (
    <View style={styles.field}>
      <Txt variant="labelMd">{label}</Txt>
      <View style={styles.controlRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityValue={{ text: displayText || placeholder }}
          onPress={handleOpen}
          style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
        >
          <Icon name="calendar_today" size={16} color={colors.inkSoft} />
          <Txt
            variant="bodyMd"
            color={displayText ? colors.ink : colors.outline}
            tabular
            style={styles.valueText}
          >
            {displayText || placeholder}
          </Txt>
        </Pressable>
        {optional && Boolean(value) && (
          <IconButton
            icon="close"
            label={`${label} 지우기`}
            size={32}
            iconSize={15}
            color={colors.inkSoft}
            onPress={handleClear}
            style={styles.clearButton}
          />
        )}
      </View>

      {Platform.OS === 'android' && open && (
        <DateTimePicker
          value={draftDate}
          mode="date"
          display="spinner"
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onChange={handleAndroidChange}
        />
      )}

      {Platform.OS === 'ios' && (
        <Sheet visible={open} onClose={() => setOpen(false)} title={label}>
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
            {optional && (
              <Button kind="outline" label="지우기" onPress={handleClear} />
            )}
            <Button
              kind="charcoal"
              label="확인"
              onPress={handleConfirm}
              style={styles.grow}
            />
          </View>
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
  clearButton: {
    marginRight: space.xs,
    borderRadius: radius.full,
  },
  pressed: { opacity: 0.7 },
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
