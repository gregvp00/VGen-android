import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { DARK_PALETTE, LIGHT_PALETTE, type ThemeMode, type ThemePalette } from './tokens';
import { usePreferences } from '../store/preferences';

interface ThemeContextValue {
  readonly palette: ThemePalette;
  readonly mode: ThemeMode;
  readonly setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const { themeMode, setThemeMode } = usePreferences();

  const value = useMemo<ThemeContextValue>(() => {
    const resolvedDark =
      themeMode === 'dark' || (themeMode === 'system' && systemScheme !== 'light');
    return {
      palette: resolvedDark ? DARK_PALETTE : LIGHT_PALETTE,
      mode: themeMode,
      setMode: setThemeMode,
    };
  }, [themeMode, systemScheme, setThemeMode]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
