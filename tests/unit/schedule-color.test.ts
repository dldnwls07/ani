import { describe, expect, it } from 'vitest'
import {
  contrastRatio,
  CUSTOM_COLOR_SWATCHES,
  CUSTOM_HUE_ANGLES,
  getColorTone,
  getContrastIconColor,
  type HexColor,
  hslToHex,
  isValidScheduleColor,
  normalizeHexColor,
  PRESET_SCHEDULE_COLOR_HEX,
  resolveScheduleHex,
  sameScheduleColor,
} from '@/domain/schedule/utils/scheduleColor'

describe('scheduleColor', () => {
  it('normalizes 3-, 6-, and 8-digit hex colors into uppercase #RRGGBB', () => {
    expect(normalizeHexColor('#f3a')).toBe('#FF33AA')
    expect(normalizeHexColor(' 2563eb ')).toBe('#2563EB')
    expect(normalizeHexColor('#34c759ff')).toBe('#34C759')
    expect(normalizeHexColor('#FF3B30')).toBe('#FF3B30')
    expect(normalizeHexColor('')).toBeNull()
    expect(normalizeHexColor('#12345')).toBeNull()
    expect(normalizeHexColor('#GGGGGG')).toBeNull()
    expect(normalizeHexColor(null)).toBeNull()
  })

  it('validates and resolves both legacy preset names and custom #RRGGBB colors', () => {
    expect(isValidScheduleColor('BLUE')).toBe(true)
    expect(isValidScheduleColor('#2563EB')).toBe(true)
    expect(isValidScheduleColor('#2563eb')).toBe(false)
    expect(isValidScheduleColor('RED')).toBe(false)

    expect(resolveScheduleHex('BLUE')).toBe(PRESET_SCHEDULE_COLOR_HEX.BLUE)
    expect(resolveScheduleHex('#34C759')).toBe('#34C759')
    expect(resolveScheduleHex(null)).toBeNull()

    expect(sameScheduleColor('BLUE', '#2563EB')).toBe(true)
    expect(sameScheduleColor('#34C759', '#34C759')).toBe(true)
    expect(sameScheduleColor('BLUE', '#34C759')).toBe(false)
  })

  it('derives WCAG AA+ text contrast (>= 4.5:1) and visible accents (>= 3:1) for any color', () => {
    const samples: HexColor[] = [
      '#FFFFFF',
      '#000000',
      '#FFFF00',
      '#00FF00',
      '#00FFFF',
      '#FF00FF',
      '#FF3B30',
      '#FFCC00',
      '#34C759',
      '#007AFF',
      '#FFD1DC',
      ...Object.values(PRESET_SCHEDULE_COLOR_HEX),
      ...CUSTOM_COLOR_SWATCHES,
      ...CUSTOM_HUE_ANGLES.flatMap((h) => [
        hslToHex(h, 0.76, 0.46),
        hslToHex(h, 0.58, 0.62),
        hslToHex(h, 0.68, 0.34),
      ]),
    ]

    for (const hex of samples) {
      const tone = getColorTone(hex)
      expect(contrastRatio(tone.text, tone.tint), `${hex} text on tint`).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(tone.dot, '#FFFFFF'), `${hex} dot on white`).toBeGreaterThanOrEqual(3.0)
      expect(
        contrastRatio(getContrastIconColor(hex), hex),
        `${hex} checkmark on swatch`
      ).toBeGreaterThanOrEqual(4.0)
    }
  })
})
