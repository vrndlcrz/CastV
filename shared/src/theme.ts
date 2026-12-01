/**
 * CastV design tokens (dark-only theme, 4 px grid, 8 px corner radius).
 */
export const THEME = {
  colors: {
    bg: '#0B0B0B',
    surface: '#181818',
    surfaceHover: '#242424',
    border: '#2E2E2E',
    primary: '#E11D2E',
    primaryPressed: '#B20F1F',
    accentText: '#FF4D5A',
    text: '#FFFFFF',
    textMuted: '#B3B3B3',
    success: '#2ECC71',
    warning: '#F5A623',
    videoBg: '#000000',
  },
  font: {
    family: 'Inter',
    weights: {
      regular: '400',
      medium: '500',
      semibold: '600',
      bold: '700',
    },
  },
  radius: 8,
  grid: 4,
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 32,
  },
} as const;

export type ThemeTokens = typeof THEME;
