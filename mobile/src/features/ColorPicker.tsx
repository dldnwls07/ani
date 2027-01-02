import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import {
  CUSTOM_COLOR_SWATCHES,
  CUSTOM_HUE_ANGLES,
  getColorTone,
  getContrastIconColor,
  type HexColor,
  hslToHex,
  normalizeHexColor,
} from '@/domain/schedule/utils/scheduleColor'
import { Icon } from '../ui/Icon'
import { Button, Field, Segmented, Txt } from '../ui/primitives'
import { borders, colors, MIN_TOUCH_TARGET, radius, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'

type TonePreset = 'VIVID' | 'SOFT' | 'DEEP'

const TONE_OPTIONS: readonly { value: TonePreset; label: string }[] = [
  { value: 'VIVID', label: '선명하게' },
  { value: 'SOFT', label: '부드럽게' },
  { value: 'DEEP', label: '진하게' },
]

const TONE_SL: Record<TonePreset, readonly [number, number]> = {
  VIVID: [0.76, 0.46],
  SOFT: [0.58, 0.62],
  DEEP: [0.68, 0.34],
}

const SWATCH_SIZE = 28

interface ColorPickerProps {
  /** Currently active #RRGGBB hex color, or null when using default. */
  value: HexColor | null
  /** Label shown in the live calendar bar preview. */
  previewLabel: string
  /** Optional reset button label (e.g. "기본 색" or "애플 달력 색"). */
  resetLabel?: string
  onChange: (color: HexColor | null) => void
}

/**
 * Shared free-form color picker for schedule forms and Apple Calendar per-calendar overrides.
 * Offers curated quick swatches, 36 hue/tone combinations, and direct #RRGGBB hex input.
 */
export function ColorPicker({ value, previewLabel, resetLabel, onChange }: ColorPickerProps) {
  const [tonePreset, setTonePreset] = useState<TonePreset>('VIVID')
  const [draft, setDraft] = useState<{ base: HexColor | null; text: string } | null>(null)

  const hexInput = draft && draft.base === value ? draft.text : (value ?? '')
  const [sat, light] = TONE_SL[tonePreset]
  const hueSwatches = CUSTOM_HUE_ANGLES.map((hue) => hslToHex(hue, sat, light))
  const previewTone = value ? getColorTone(value) : null
  const trimmedHex = hexInput.trim()
  const hexInvalid =
    trimmedHex.replace(/^#/, '').length >= 6 && !/^#?[0-9a-fA-F]{6}$/.test(trimmedHex)

  const pick = (next: HexColor | null) => {
    setDraft(null)
    onChange(next)
  }

  const handleHexChange = (raw: string) => {
    const cleaned = raw.replace(/[^#0-9a-fA-F]/g, '').slice(0, 7)
    if (/^#?[0-9a-fA-F]{6}$/.test(cleaned)) {
      const normalized = normalizeHexColor(cleaned)
      if (normalized) {
        pick(normalized)
        return
      }
    }
    setDraft({ base: value, text: cleaned })
  }

  return (
    <View style={styles.container}>
      {previewTone && (
        <View
          style={[
            styles.previewBar,
            { backgroundColor: previewTone.tint, borderLeftColor: previewTone.dot },
          ]}
        >
          <Txt variant="labelSmStrong" color={previewTone.text} numberOfLines={1}>
            {previewLabel}
          </Txt>
        </View>
      )}

      <SwatchGrid
        swatches={CUSTOM_COLOR_SWATCHES}
        selected={value}
        onPick={pick}
      />

      <Segmented
        label="색상 톤"
        options={TONE_OPTIONS}
        value={tonePreset}
        onChange={setTonePreset}
      />

      <SwatchGrid
        swatches={hueSwatches}
        selected={value}
        onPick={pick}
      />

      <View style={styles.hexRow}>
        <View style={styles.hexField}>
          <Field
            label="색상 코드"
            placeholder="예: #2563EB"
            value={hexInput}
            onChangeText={handleHexChange}
            maxLength={7}
            autoCapitalize="characters"
            autoCorrect={false}
          />
        </View>
        {resetLabel && value !== null && (
          <View style={styles.resetButton}>
            <Button small kind="soft" label={resetLabel} onPress={() => pick(null)} />
          </View>
        )}
      </View>
      {hexInvalid && (
        <Txt variant="bodySm" color={colors.onPrimaryTint}>
          6자리 색상 코드(#RRGGBB)를 입력해 주세요
        </Txt>
      )}
    </View>
  )
}

function SwatchGrid({
  swatches,
  selected,
  onPick,
}: {
  swatches: readonly HexColor[]
  selected: HexColor | null
  onPick: (hex: HexColor) => void
}) {
  return (
    <View style={styles.grid}>
      {swatches.map((hex) => {
        const isSelected = selected === hex
        return (
          <Touchable
            key={hex}
            accessibilityRole="button"
            accessibilityLabel={`${hex} 색상`}
            accessibilityState={{ selected: isSelected }}
            onPress={() => onPick(hex)}
            style={styles.cell}
          >
            <View
              style={[
                styles.swatch,
                { backgroundColor: hex },
                isSelected && styles.swatchSelected,
              ]}
            >
              {isSelected && <Icon name="check" size={18} color={getContrastIconColor(hex)} />}
            </View>
          </Touchable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
    paddingTop: space.sm,
    gap: space.sm,
    backgroundColor: colors.surfaceRaised,
    borderTopWidth: borders.hairline,
    borderTopColor: colors.hairline,
  },
  previewBar: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderLeftWidth: borders.ribbon,
    borderRadius: radius.xs,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    // Rounded down: six cells of 16.6667% add up to more than the row, and the sixth wraps.
    width: '16.66%',
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: {
    width: SWATCH_SIZE,
    height: SWATCH_SIZE,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: borders.hairline,
    borderColor: colors.hairline,
  },
  swatchSelected: {
    borderWidth: 2,
    borderColor: colors.ink,
  },
  hexRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.sm,
  },
  hexField: { flex: 1 },
  resetButton: { paddingBottom: space.xs },
})
