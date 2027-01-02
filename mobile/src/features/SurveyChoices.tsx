import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { MAX_OTHER_LENGTH } from '@/domain/course/entities/CourseAnswers'
import { Icon } from '../ui/Icon'
import { Input, Txt } from '../ui/primitives'
import { borders, colors, MIN_TOUCH_TARGET, radius, space, typography } from '../ui/theme'
import { Touchable } from '../ui/Touchable'

const OTHER_LABEL = '기타 (직접 쓰기)'

interface SurveyProgressProps {
  current: number
  total: number
}

/** Thin continuous progress bar along the top of the course survey. */
export function SurveyProgress({ current, total }: SurveyProgressProps) {
  const ratio = Math.max(0, Math.min(1, total > 0 ? current / total : 0))
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`진행도 ${total}개 중 ${current}번째`}
      accessibilityValue={{ min: 0, max: total, now: current }}
      style={styles.progressTrack}
    >
      <View style={[styles.progressFill, { width: `${ratio * 100}%` }]} />
    </View>
  )
}

interface OtherOption {
  readonly text: string
  readonly placeholder: string
  readonly onChange: (text: string) => void
}

interface SurveyOptionGridProps<T extends string> {
  labels: Record<T, string>
  selected: readonly T[]
  onChange: (selected: T[]) => void
  other: OtherOption
}

/** Two-column flat paper tiles for multi-select questions, plus an inline expanding "기타" row. */
export function SurveyOptionGrid<T extends string>({
  labels,
  selected,
  onChange,
  other,
}: SurveyOptionGridProps<T>) {
  const [otherOpen, setOtherOpen] = useState(false)
  const isOtherActive = otherOpen || other.text !== ''
  const entries = Object.keys(labels) as T[]
  const rows: T[][] = []
  for (let i = 0; i < entries.length; i += 2) rows.push(entries.slice(i, i + 2))

  const toggle = (value: T) =>
    onChange(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value])

  const toggleOther = () => {
    if (isOtherActive) {
      setOtherOpen(false)
      other.onChange('')
    } else {
      setOtherOpen(true)
    }
  }

  return (
    <View style={styles.grid}>
      {rows.map((row) => (
        <View key={row.join('-')} style={styles.gridRow}>
          {row.map((value) => {
            const isSelected = selected.includes(value)
            return (
              <Touchable
                key={value}
                accessibilityRole="button"
                accessibilityLabel={labels[value]}
                accessibilityState={{ selected: isSelected }}
                onPress={() => toggle(value)}
                style={[styles.tile, isSelected && styles.cardSelected]}
              >
                <Txt
                  variant={isSelected ? 'labelLg' : 'bodyMd'}
                  color={isSelected ? colors.onPrimaryTint : colors.ink}
                  style={styles.grow}
                >
                  {labels[value]}
                </Txt>
                <SelectionMark selected={isSelected} />
              </Touchable>
            )
          })}
          {row.length === 1 && <View style={styles.grow} />}
        </View>
      ))}
      <OtherToggleCard
        active={isOtherActive}
        autoFocus={otherOpen}
        onPress={toggleOther}
        other={other}
      />
    </View>
  )
}

interface SurveyOptionListProps<T extends string> {
  labels: Record<T, string>
  selected: T | null
  onChange: (selected: T | null) => void
  other?: OtherOption
}

/** Stacked flat paper rows for single-select questions. Re-tapping clears the choice. */
export function SurveyOptionList<T extends string>({
  labels,
  selected,
  onChange,
  other,
}: SurveyOptionListProps<T>) {
  const [otherOpen, setOtherOpen] = useState(false)
  const isOtherActive = Boolean(other && selected === null && (otherOpen || other.text !== ''))

  const choosePreset = (value: T) => {
    if (other) {
      setOtherOpen(false)
      if (other.text !== '') other.onChange('')
    }
    onChange(selected === value ? null : value)
  }

  const toggleOther = () => {
    if (!other) return
    if (isOtherActive) {
      setOtherOpen(false)
      other.onChange('')
    } else {
      onChange(null)
      setOtherOpen(true)
    }
  }

  return (
    <View style={styles.list}>
      {(Object.keys(labels) as T[]).map((value) => {
        const isSelected = selected === value
        return (
          <Touchable
            key={value}
            accessibilityRole="button"
            accessibilityLabel={labels[value]}
            accessibilityState={{ selected: isSelected }}
            onPress={() => choosePreset(value)}
            style={[styles.listCard, isSelected && styles.cardSelected]}
          >
            <Txt
              variant={isSelected ? 'titleMd' : 'bodyMd'}
              color={isSelected ? colors.onPrimaryTint : colors.ink}
              style={styles.grow}
            >
              {labels[value]}
            </Txt>
            <SelectionMark selected={isSelected} />
          </Touchable>
        )
      })}
      {other && (
        <OtherToggleCard
          active={isOtherActive}
          autoFocus={otherOpen}
          onPress={toggleOther}
          other={other}
        />
      )}
    </View>
  )
}

function OtherToggleCard({
  active,
  autoFocus,
  onPress,
  other,
}: {
  active: boolean
  autoFocus: boolean
  onPress: () => void
  other: OtherOption
}) {
  return (
    <View style={[styles.otherCard, active && styles.cardSelected]}>
      <Touchable
        accessibilityRole="button"
        accessibilityLabel={OTHER_LABEL}
        accessibilityState={{ selected: active, expanded: active }}
        onPress={onPress}
        style={[styles.otherToggle, active && styles.otherToggleActive]}
      >
        <Icon
          name={active ? 'check' : 'add'}
          size={18}
          color={active ? colors.onPrimaryTint : colors.inkSoft}
        />
        <Txt
          variant={active ? 'labelLg' : 'bodyMd'}
          color={active ? colors.onPrimaryTint : colors.inkSoft}
          style={styles.grow}
        >
          {OTHER_LABEL}
        </Txt>
      </Touchable>
      {active && (
        <View style={styles.otherInputWrap}>
          <Input
            label="직접 쓰기"
            placeholder={other.placeholder}
            maxLength={MAX_OTHER_LENGTH}
            returnKeyType="done"
            autoFocus={autoFocus}
            value={other.text}
            onChangeText={other.onChange}
            style={styles.otherField}
          />
        </View>
      )}
    </View>
  )
}

function SelectionMark({ selected }: { selected: boolean }) {
  return (
    <View style={[styles.mark, selected && styles.markSelected]}>
      {selected && <Icon name="check" size={13} color={colors.onPrimary} />}
    </View>
  )
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  progressTrack: {
    height: 3,
    backgroundColor: colors.track,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: radius.full,
  },
  grid: { gap: space.sm },
  gridRow: { flexDirection: 'row', gap: space.sm },
  tile: {
    flex: 1,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.md,
  },
  list: { gap: space.sm },
  listCard: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.md,
  },
  cardSelected: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.primary,
  },
  otherCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  otherToggle: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  otherToggleActive: {
    backgroundColor: colors.primaryTint,
  },
  otherInputWrap: {
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    backgroundColor: colors.card,
  },
  otherField: {
    ...typography.bodyMd,
    lineHeight: undefined,
    minHeight: MIN_TOUCH_TARGET,
    color: colors.ink,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  mark: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: borders.ring,
    borderColor: colors.outline,
    borderRadius: radius.full,
  },
  markSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
})
