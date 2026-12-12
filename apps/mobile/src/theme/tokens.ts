export type ThemeMode = 'system' | 'dark' | 'light';

export interface ThemePalette {
  readonly isDark: boolean;
  readonly bg: string;
  readonly surface: string;
  readonly surfaceElevated: string;
  readonly surfacePressed: string;
  readonly border: string;
  readonly text: string;
  readonly textSecondary: string;
  readonly textMuted: string;
  readonly accent: string;
  readonly accentText: string;
  readonly primary: string;
  readonly primaryText: string;
  readonly openBg: string;
  readonly openText: string;
  readonly waitlistBg: string;
  readonly waitlistText: string;
  readonly closedBg: string;
  readonly closedText: string;
  readonly saleBg: string;
  readonly saleText: string;
  readonly verified: string;
  readonly starSeller: string;
  readonly danger: string;
  readonly tabBarBg: string;
  readonly overlay: string;
}

export const DARK_PALETTE: ThemePalette = {
  isDark: true,
  bg: '#14151F',
  surface: '#1C1E2C',
  surfaceElevated: '#25283B',
  surfacePressed: '#2F334A',
  border: '#2E3247',
  text: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#8B95B0',
  accent: '#B8FF2E',
  accentText: '#111827',
  primary: '#8B5CF6',
  primaryText: '#FFFFFF',
  openBg: '#B8FF2E',
  openText: '#0F172A',
  waitlistBg: '#F59E0B',
  waitlistText: '#0F172A',
  closedBg: '#334155',
  closedText: '#E2E8F0',
  saleBg: '#7C3AED',
  saleText: '#FFFFFF',
  verified: '#38BDF8',
  starSeller: '#F472B6',
  danger: '#F43F5E',
  tabBarBg: '#11121B',
  overlay: 'rgba(10, 11, 18, 0.78)',
};

export const LIGHT_PALETTE: ThemePalette = {
  isDark: false,
  bg: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceElevated: '#F1F5F9',
  surfacePressed: '#E2E8F0',
  border: '#E2E8F0',
  text: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#64748B',
  accent: '#84CC16',
  accentText: '#0F172A',
  primary: '#7C3AED',
  primaryText: '#FFFFFF',
  openBg: '#BEF264',
  openText: '#14532D',
  waitlistBg: '#FDE68A',
  waitlistText: '#78350F',
  closedBg: '#E2E8F0',
  closedText: '#475569',
  saleBg: '#7C3AED',
  saleText: '#FFFFFF',
  verified: '#0284C7',
  starSeller: '#DB2777',
  danger: '#E11D48',
  tabBarBg: '#FFFFFF',
  overlay: 'rgba(15, 23, 42, 0.72)',
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;
