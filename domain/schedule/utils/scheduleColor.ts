// ============================================================
// Schedule color helpers (Domain layer): hex normalization & WCAG-safe tones
// ============================================================

export type HexColor = `#${string}`

export const PRESET_SCHEDULE_COLORS = ['ORANGE', 'YELLOW', 'GREEN', 'BLUE', 'PURPLE', 'PINK'] as const

export type PresetScheduleColor = (typeof PRESET_SCHEDULE_COLORS)[number]

/** Either one of the legacy preset names or an uppercase #RRGGBB hex color. */
export type ScheduleColor = PresetScheduleColor | HexColor

/** Exact hex for each legacy preset name (shared with the UI theme to avoid duplication). */
export const PRESET_SCHEDULE_COLOR_HEX: Record<PresetScheduleColor, HexColor> = {
  ORANGE: '#C0560B',
  YELLOW: '#9A6B00',
  GREEN: '#3F7D20',
  BLUE: '#2563EB',
  PURPLE: '#7C3AED',
  PINK: '#C0267E',
}

/** Curated quick palette for custom schedule & Apple Calendar color overrides. */
export const CUSTOM_COLOR_SWATCHES: readonly HexColor[] = [
  '#C24141', // Crimson
  '#C0560B', // Orange
  '#9A6B00', // Amber
  '#3F7D20', // Green
  '#0F766E', // Teal
  '#0369A1', // Sky
  '#2563EB', // Blue
  '#4F46E5', // Indigo
  '#7C3AED', // Purple
  '#C0267E', // Pink
  '#8B5E3C', // Brown
  '#475569', // Slate
]

/** 12 evenly spaced hue angles for free custom color selection. */
export const CUSTOM_HUE_ANGLES = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330] as const

export interface ScheduleColorTone {
  /** Soft tinted background for month bars and timetable blocks. */
  readonly tint: HexColor
  /** Crisp accent color for ribbons, borders, and dots (visible on white). */
  readonly dot: HexColor
  /** Foreground text guaranteed >= 4.5:1 WCAG AA contrast against `tint`. */
  readonly text: HexColor
}

const WHITE: HexColor = '#FFFFFF'
const DARK_INK: HexColor = '#1C1917'

export function isPresetScheduleColor(value: unknown): value is PresetScheduleColor {
  return typeof value === 'string' && (PRESET_SCHEDULE_COLORS as readonly string[]).includes(value)
}

/**
 * Normalizes #RGB, #RRGGBB, or #RRGGBBAA (with or without leading #) into uppercase #RRGGBB.
 * Returns null for anything that is not a valid hex color.
 */
export function normalizeHexColor(raw: unknown): HexColor | null {
  if (typeof raw !== 'string') return null
  const stripped = raw.trim().replace(/^#/, '')
  if (/^[0-9a-fA-F]{3}$/.test(stripped)) {
    const expanded = [...stripped].map((ch) => ch + ch).join('')
    return `#${expanded.toUpperCase()}`
  }
  if (/^[0-9a-fA-F]{6}$/.test(stripped)) {
    return `#${stripped.toUpperCase()}`
  }
  if (/^[0-9a-fA-F]{8}$/.test(stripped)) {
    return `#${stripped.slice(0, 6).toUpperCase()}`
  }
  return null
}

export function isValidScheduleColor(value: unknown): value is ScheduleColor {
  if (isPresetScheduleColor(value)) return true
  return typeof value === 'string' && /^#[0-9A-F]{6}$/.test(value)
}

export function resolveScheduleHex(color: ScheduleColor | null | undefined): HexColor | null {
  if (!color) return null
  if (isPresetScheduleColor(color)) return PRESET_SCHEDULE_COLOR_HEX[color]
  return normalizeHexColor(color)
}

export function sameScheduleColor(
  a: ScheduleColor | null | undefined,
  b: ScheduleColor | null | undefined
): boolean {
  const hexA = resolveScheduleHex(a)
  const hexB = resolveScheduleHex(b)
  return hexA !== null && hexA === hexB
}

function hexToRgb(hex: HexColor): [number, number, number] {
  const safe = normalizeHexColor(hex) ?? DARK_INK
  return [
    parseInt(safe.slice(1, 3), 16),
    parseInt(safe.slice(3, 5), 16),
    parseInt(safe.slice(5, 7), 16),
  ]
}

function rgbToHex(r: number, g: number, b: number): HexColor {
  const byte = (n: number) =>
    Math.min(255, Math.max(0, Math.round(Number.isFinite(n) ? n : 0)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase()
  return `#${byte(r)}${byte(g)}${byte(b)}`
}

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0)
  else if (max === gn) h = (bn - rn) / d + 2
  else h = (rn - gn) / d + 4
  return [(h * 60) % 360, s, l]
}

export function hslToHex(h: number, s: number, l: number): HexColor {
  const safeH = Number.isFinite(h) ? h : 0
  const safeS = Number.isFinite(s) ? s : 0
  const safeL = Number.isFinite(l) ? l : 0
  const hue = ((safeH % 360) + 360) % 360
  const sat = Math.min(1, Math.max(0, safeS))
  const lig = Math.min(1, Math.max(0, safeL))
  const c = (1 - Math.abs(2 * lig - 1)) * sat
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1))
  const m = lig - c / 2
  let rn = 0
  let gn = 0
  let bn = 0
  if (hue < 60) [rn, gn, bn] = [c, x, 0]
  else if (hue < 120) [rn, gn, bn] = [x, c, 0]
  else if (hue < 180) [rn, gn, bn] = [0, c, x]
  else if (hue < 240) [rn, gn, bn] = [0, x, c]
  else if (hue < 300) [rn, gn, bn] = [x, 0, c]
  else [rn, gn, bn] = [c, 0, x]
  return rgbToHex((rn + m) * 255, (gn + m) * 255, (bn + m) * 255)
}

export function hexToHsl(hex: HexColor): [number, number, number] {
  const [r, g, b] = hexToRgb(hex)
  return rgbToHsl(r, g, b)
}

function relativeLuminance(hex: HexColor): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const n = channel / 255
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG 2.0 contrast ratio between two #RRGGBB colors (1 to 21). */
export function contrastRatio(first: HexColor, second: HexColor): number {
  const l1 = relativeLuminance(first)
  const l2 = relativeLuminance(second)
  const [light, dark] = l1 >= l2 ? [l1, l2] : [l2, l1]
  return (light + 0.05) / (dark + 0.05)
}

/** Picks whichever of white or dark ink yields higher contrast (always >= 4:1, WCAG non-text AA+). */
export function getContrastIconColor(background: HexColor): HexColor {
  return contrastRatio(WHITE, background) >= contrastRatio(DARK_INK, background) ? WHITE : DARK_INK
}

/**
 * Derives an accessible light-mode bar/block tone from any arbitrary #RRGGBB color
 * (e.g. an Apple Calendar color or user-chosen custom hex).
 */
export function getColorTone(hex: HexColor): ScheduleColorTone {
  const safeHex = normalizeHexColor(hex) ?? DARK_INK
  const [h, s, l] = hexToHsl(safeHex)

  // Cap base lightness so even pale pastels or white produce a visible soft tint on white cards.
  const tintBase = hslToHex(h, s, Math.min(l, 0.54))
  const [br, bg, bb] = hexToRgb(tintBase)
  const tint = rgbToHex(br * 0.16 + 255 * 0.84, bg * 0.16 + 255 * 0.84, bb * 0.16 + 255 * 0.84)

  // Darken very bright accents (like bright yellow) until clearly visible on white (>= 3:1).
  let dot = safeHex
  let dotL = l
  while (contrastRatio(dot, WHITE) < 3.0 && dotL > 0.08) {
    dotL = Math.max(0.08, dotL - 0.05)
    dot = hslToHex(h, Math.min(s, 0.85), dotL)
  }

  // Darken text along the same hue until it reaches WCAG AA+ (>= 4.8:1) on `tint`.
  let textL = Math.min(l, 0.42)
  let text = hslToHex(h, Math.min(s, 0.85), textL)
  while (contrastRatio(text, tint) < 4.8 && textL > 0.04) {
    textL = Math.max(0.04, textL - 0.03)
    text = hslToHex(h, Math.min(s, 0.85), textL)
  }
  if (contrastRatio(text, tint) < 4.5) text = DARK_INK

  return { tint, dot, text }
}
