import type { TextStyle, ViewStyle } from 'react-native'

// "Warm Paper Diary" tokens. Source: DESIGN.md of the approved Stitch project (v2 contrast & hierarchy polish).
export const colors = {
  primary: '#C24141',
  onPrimary: '#FFFFFF',
  primaryTint: '#FCEAEA',
  onPrimaryTint: '#9E2F2F',
  surface: '#F5F0EA',
  card: '#FFFFFF',
  track: '#EAE3DA',
  ink: '#1C1917',
  inkSoft: '#57534E',
  outline: '#8C857D',
  hairline: '#E4DDD4',
  charcoal: '#1C1917',
  onCharcoal: '#FAF8F5',
  successTint: '#EAF5EF',
  onSuccessTint: '#1F5C41',
  warning: '#B87A1E',
  warningTint: '#FDF4E3',
  onWarningTint: '#7D5110',
  scrim: 'rgba(28, 25, 23, 0.35)',
} as const

/** Who a schedule is for: the signed-in person, their partner or both. */
export const ownerColors = {
  ME: colors.primary,
  PARTNER: colors.onSuccessTint,
  BOTH: colors.charcoal,
} as const

export const radius = { sm: 8, md: 12, lg: 16, xl: 24, full: 9999 } as const

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, section: 24 } as const

/** Content column width on tablets and in the browser. */
export const MAX_CONTENT_WIDTH = 448
export const TAB_BAR_HEIGHT = 68

export const shadows: Record<'card' | 'segment' | 'tabBar', ViewStyle> = {
  card: {
    shadowColor: '#1C1917',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 1,
  },
  segment: {
    shadowColor: '#1C1917',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.07,
    shadowRadius: 3,
    elevation: 1,
  },
  tabBar: {
    shadowColor: '#1C1917',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 8,
  },
}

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
  letterSpacing = 0
): TextStyle => ({ fontFamily, fontSize, lineHeight, letterSpacing, includeFontPadding: false })

export const typography = {
  displayLg: type(fonts.bold, 32, 38, -0.5),
  headlineLg: type(fonts.bold, 24, 32, -0.4),
  headlineMd: type(fonts.bold, 20, 28, -0.3),
  titleLg: type(fonts.semibold, 17, 24, -0.2),
  titleMd: type(fonts.semibold, 15, 22, -0.1),
  bodyMd: type(fonts.regular, 14, 21),
  bodySm: type(fonts.regular, 13, 19),
  labelLg: type(fonts.semibold, 14, 20),
  labelMd: type(fonts.medium, 13, 18),
  labelSm: type(fonts.medium, 12, 16),
  labelSmStrong: type(fonts.semibold, 12, 16),
  monoLg: type(fonts.mono, 22, 28, 2),
} as const
