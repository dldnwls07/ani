import { StyleSheet, type Insets, type TextStyle, type ViewStyle } from 'react-native'
import {
  getColorTone,
  PRESET_SCHEDULE_COLOR_HEX,
  resolveScheduleHex,
  type ScheduleColor,
  type ScheduleColorTone,
} from '@/domain/schedule/utils/scheduleColor'

/**
 * "Warm Paper Diary — Editorial" Design Tokens (Light-only)
 * Verified WCAG AA+ contrast ratios:
 * - ink (#1C1917) on surface (#F5F0EA): 15.44:1 (AAA)
 * - inkSoft (#57534E) on surface (#F5F0EA): 6.73:1 (AA+)
 * - inkMuted (#6E675F) on surface (#F5F0EA): 4.92:1 (AA) / on card (#FFFFFF): 5.57:1
 * - onPrimary (#FFFFFF) on primary (#C24141): 5.09:1 (AA)
 * - primary (#C24141) on card (#FFFFFF): 5.09:1 (AA)
 * - onPrimaryTint (#9E2F2F) on primaryTint (#FCEAEA): 6.24:1 (AA+)
 * - onSuccessTint (#1F5C41) on successTint (#EAF5EF): 7.06:1 (AAA)
 * - saturday (#365B7C) on card (#FFFFFF): 7.13:1 (AAA)
 */
export const colors = {
  // Brand & Primary (ME)
  primary: '#C24141',
  onPrimary: '#FFFFFF',
  primaryTint: '#FCEAEA',
  onPrimaryTint: '#9E2F2F',

  // Warm Paper Surfaces (4-tier hierarchy)
  surface: '#F5F0EA',
  surfaceRaised: '#FAF7F2',
  card: '#FFFFFF',
  track: '#EAE3DA',

  // Ink & Rules
  ink: '#1C1917',
  inkSoft: '#57534E',
  inkMuted: '#6E675F',
  outline: '#8C857D',
  hairline: '#E4DDD4',

  // Charcoal CTA (BOTH)
  charcoal: '#1C1917',
  onCharcoal: '#FAF8F5',

  // Partner / Verified
  successTint: '#EAF5EF',
  onSuccessTint: '#1F5C41',

  // Semantic / Calendar Accents
  warning: '#B87A1E',
  warningTint: '#FDF4E3',
  onWarningTint: '#7D5110',
  saturday: '#365B7C',

  // Overlay
  scrim: 'rgba(28, 25, 23, 0.35)',
} as const

/** Who a schedule is for. Color alone is never enough, so pair it with `ATTENDEE_LABELS`. */
export const ownerMeta = {
  ME: { dot: colors.primary, tint: colors.primaryTint, text: colors.onPrimaryTint },
  PARTNER: { dot: colors.onSuccessTint, tint: colors.successTint, text: colors.onSuccessTint },
  BOTH: { dot: colors.charcoal, tint: colors.track, text: colors.ink },
} as const

/** A mark of the couple's own. White text is readable on each, and each is visible on every bar. */
export const scheduleColors = PRESET_SCHEDULE_COLOR_HEX

/**
 * Resolves the calendar bar/block/ribbon tone for a schedule.
 * When a schedule or imported Apple Calendar specifies a color, derives a WCAG AA+ tone from it;
 * otherwise falls back to the owner's default color (`ME`, `PARTNER`, `BOTH`).
 */
export function resolveScheduleTone(
  color: ScheduleColor | null | undefined,
  owner: keyof typeof ownerMeta
): ScheduleColorTone {
  const hex = resolveScheduleHex(color)
  return hex ? getColorTone(hex) : ownerMeta[owner]
}

export const radius = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  full: 9999,
} as const

/** Strict 4pt/4dp grid. */
export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  section: 24,
  editorial: 32,
} as const

export const MAX_CONTENT_WIDTH = 448
export const TAB_BAR_HEIGHT = 58
export const MIN_TOUCH_TARGET = 48
/** Drawn height of a small button, a chip and a segment, so that neighbours line up. */
export const COMPACT_HEIGHT = 36

/** Expands hit area of compact visual controls to at least 48x48. */
export function hitSlopFor(visualWidth: number, visualHeight = visualWidth): Insets {
  const horizontal = Math.max(0, Math.ceil((MIN_TOUCH_TARGET - visualWidth) / 2))
  const vertical = Math.max(0, Math.ceil((MIN_TOUCH_TARGET - visualHeight) / 2))
  return { top: vertical, bottom: vertical, left: horizontal, right: horizontal }
}

/** One line of a grouped form. It draws the line that separates it from the row above. */
export const formRow = {
  minHeight: MIN_TOUCH_TARGET,
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: space.md,
  paddingHorizontal: space.lg,
  borderTopWidth: 1,
  borderTopColor: colors.hairline,
} as const

/** Editorial hairline rule & card accent ribbon widths. */
export const borders = {
  hairline: StyleSheet.hairlineWidth,
  ribbon: 3,
  ring: 1.5,
} as const

/** Warm sepia-tinted elevation (replaces heavy gray stroke borders on cards). */
export const shadows: Record<'none' | 'card' | 'segment' | 'floating' | 'tabBar', ViewStyle> = {
  none: {},
  card: {
    shadowColor: '#2B2118',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.055,
    shadowRadius: 10,
    elevation: 1,
  },
  segment: {
    shadowColor: '#2B2118',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 1,
  },
  floating: {
    shadowColor: '#2B2118',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 4,
  },
  tabBar: {
    shadowColor: '#2B2118',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 6,
  },
}

export const motion = {
  fast: 140,
  normal: 220,
  sheetEasing: [0.2, 0, 0, 1] as const,
  /** A press has to show on white and cream surfaces too, so it both fades and shrinks. */
  pressOpacity: 0.6,
  pressScale: 0.97,
  disabledOpacity: 0.45,
} as const

export const fonts = {
  regular: 'NotoSansKR_400Regular',
  medium: 'NotoSansKR_500Medium',
  semibold: 'NotoSansKR_600SemiBold',
  bold: 'NotoSansKR_700Bold',
  mono: 'SplineSansMono_700Bold',
} as const

const type = (
  fontFamily: string,
  fontSize: number,
  lineHeight: number,
  { letterSpacing = 0, tabular = false }: { letterSpacing?: number; tabular?: boolean } = {}
): TextStyle & { lineHeight: number } => ({
  fontFamily,
  fontSize,
  lineHeight,
  letterSpacing,
  includeFontPadding: false,
  ...(tabular ? { fontVariant: ['tabular-nums'] } : null),
})

/** Every token stays >= 12pt with Korean includeFontPadding: false. */
export const typography = {
  displayLg: type(fonts.bold, 32, 38, { letterSpacing: -0.6, tabular: true }),
  editorialMonth: type(fonts.bold, 26, 32, { letterSpacing: -0.5, tabular: true }),
  headlineLg: type(fonts.bold, 24, 32, { letterSpacing: -0.4 }),
  headlineMd: type(fonts.bold, 20, 28, { letterSpacing: -0.3 }),
  titleLg: type(fonts.semibold, 17, 24, { letterSpacing: -0.2 }),
  titleMd: type(fonts.semibold, 15, 22, { letterSpacing: -0.1 }),
  bodyMd: type(fonts.regular, 14, 21),
  bodySm: type(fonts.regular, 13, 19),
  labelLg: type(fonts.semibold, 14, 20),
  labelMd: type(fonts.medium, 13, 18),
  labelSm: type(fonts.medium, 12, 16),
  labelSmStrong: type(fonts.semibold, 12, 16),
  overline: type(fonts.semibold, 12, 16, { letterSpacing: 0.8, tabular: true }),
  timeMono: type(fonts.mono, 12, 18, { letterSpacing: 0.2, tabular: true }),
  monoLg: type(fonts.mono, 22, 28, { letterSpacing: 2, tabular: true }),
} as const
