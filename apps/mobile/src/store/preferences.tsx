import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ThemeMode } from '../theme/tokens';

export type BookmarkKind = 'artist' | 'service' | 'product' | 'showcase';

export interface LocalBookmark {
  readonly id: string;
  readonly kind: BookmarkKind;
  readonly handle: string;
  readonly slug?: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly imageUrl?: string | null;
  readonly canonicalUrl: string;
  readonly savedAt: number;
}

interface PersistedPreferences {
  themeMode: ThemeMode;
  currency: string;
  showMature: boolean;
  bookmarks: LocalBookmark[];
  recentSearches: string[];
}

const STORAGE_KEY = 'vgen_android_preferences_v1';

const DEFAULT_PREFS: PersistedPreferences = {
  themeMode: 'dark',
  currency: 'USD',
  showMature: false,
  bookmarks: [],
  recentSearches: [],
};

interface PreferencesContextValue extends PersistedPreferences {
  readonly hydrated: boolean;
  setThemeMode: (mode: ThemeMode) => void;
  setCurrency: (currency: string) => void;
  setShowMature: (show: boolean) => void;
  isBookmarked: (kind: BookmarkKind, id: string) => boolean;
  toggleBookmark: (bookmark: Omit<LocalBookmark, 'savedAt'>) => void;
  addRecentSearch: (query: string) => void;
  clearRecentSearches: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<PersistedPreferences>(DEFAULT_PREFS);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw) as Partial<PersistedPreferences>;
        setPrefs({
          themeMode: parsed.themeMode ?? DEFAULT_PREFS.themeMode,
          currency: parsed.currency ?? DEFAULT_PREFS.currency,
          showMature: parsed.showMature ?? DEFAULT_PREFS.showMature,
          bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
          recentSearches: Array.isArray(parsed.recentSearches) ? parsed.recentSearches : [],
        });
      })
      .catch(() => {
        // Fallback to defaults on storage read failure
      })
      .finally(() => {
        if (active) setHydrated(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const update = useCallback(
    (updater: (prev: PersistedPreferences) => PersistedPreferences) => {
      setPrefs((prev) => {
        const next = updater(prev);
        AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });
    },
    [],
  );

  const setThemeMode = useCallback(
    (themeMode: ThemeMode) => update((p) => ({ ...p, themeMode })),
    [update],
  );

  const setCurrency = useCallback(
    (currency: string) => update((p) => ({ ...p, currency: currency.toUpperCase() })),
    [update],
  );

  const setShowMature = useCallback(
    (showMature: boolean) => update((p) => ({ ...p, showMature })),
    [update],
  );

  const bookmarkKeySet = useMemo(() => {
    const set = new Set<string>();
    for (const b of prefs.bookmarks) {
      set.add(`${b.kind}:${b.id}`);
    }
    return set;
  }, [prefs.bookmarks]);

  const isBookmarked = useCallback(
    (kind: BookmarkKind, id: string) => bookmarkKeySet.has(`${kind}:${id}`),
    [bookmarkKeySet],
  );

  const toggleBookmark = useCallback(
    (bookmark: Omit<LocalBookmark, 'savedAt'>) => {
      update((p) => {
        const exists = p.bookmarks.some(
          (b) => b.kind === bookmark.kind && b.id === bookmark.id,
        );
        if (exists) {
          return {
            ...p,
            bookmarks: p.bookmarks.filter(
              (b) => !(b.kind === bookmark.kind && b.id === bookmark.id),
            ),
          };
        }
        return {
          ...p,
          bookmarks: [{ ...bookmark, savedAt: Date.now() }, ...p.bookmarks].slice(0, 250),
        };
      });
    },
    [update],
  );

  const addRecentSearch = useCallback(
    (query: string) => {
      const cleaned = query.trim();
      if (!cleaned) return;
      update((p) => ({
        ...p,
        recentSearches: [
          cleaned,
          ...p.recentSearches.filter((q) => q.toLowerCase() !== cleaned.toLowerCase()),
        ].slice(0, 12),
      }));
    },
    [update],
  );

  const clearRecentSearches = useCallback(
    () => update((p) => ({ ...p, recentSearches: [] })),
    [update],
  );

  const value = useMemo<PreferencesContextValue>(
    () => ({
      ...prefs,
      hydrated,
      setThemeMode,
      setCurrency,
      setShowMature,
      isBookmarked,
      toggleBookmark,
      addRecentSearch,
      clearRecentSearches,
    }),
    [
      prefs,
      hydrated,
      setThemeMode,
      setCurrency,
      setShowMature,
      isBookmarked,
      toggleBookmark,
      addRecentSearch,
      clearRecentSearches,
    ],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences must be used inside PreferencesProvider');
  }
  return ctx;
}
