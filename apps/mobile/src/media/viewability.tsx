import React, { createContext, useCallback, useContext, useMemo, useRef, useSyncExternalStore } from 'react';

export interface ViewableItemToken<T = unknown> {
  readonly item: T;
  readonly isViewable: boolean;
}

/**
 * Per-list visibility store that avoids triggering React state re-renders on the parent screen
 * during scroll. Only video cards subscribe to their own item key.
 */
export class ViewabilityTracker {
  private visibleKeys = new Set<string>();
  private readonly listeners = new Map<string, Set<() => void>>();

  setVisibleKeys(nextKeys: Iterable<string>) {
    const next = new Set<string>(nextKeys);
    const changed = new Set<string>();

    for (const key of this.visibleKeys) {
      if (!next.has(key)) changed.add(key);
    }
    for (const key of next) {
      if (!this.visibleKeys.has(key)) changed.add(key);
    }

    if (changed.size === 0) return;
    this.visibleKeys = next;

    for (const key of changed) {
      const set = this.listeners.get(key);
      if (set) {
        for (const fn of set) fn();
      }
    }
  }

  isVisible(key: string): boolean {
    return this.visibleKeys.has(key);
  }

  subscribe(key: string, listener: () => void): () => void {
    let set = this.listeners.get(key);
    if (!set) {
      set = new Set();
      this.listeners.set(key, set);
    }
    set.add(listener);
    return () => {
      const current = this.listeners.get(key);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) {
        this.listeners.delete(key);
      }
    };
  }
}

const ViewabilityContext = createContext<ViewabilityTracker | null>(null);

export const LIST_VIEWABILITY_CONFIG = {
  itemVisiblePercentThreshold: 15,
  minimumViewTime: 60,
} as const;

export function ListViewabilityProvider({
  tracker,
  children,
}: {
  readonly tracker: ViewabilityTracker;
  readonly children: React.ReactNode;
}) {
  return <ViewabilityContext.Provider value={tracker}>{children}</ViewabilityContext.Provider>;
}

/**
 * Creates a stable ViewabilityTracker + `onViewableItemsChanged` handler for FlashList / FlatList.
 */
export function useListViewability<T>(getKey: (item: T) => string) {
  const tracker = useMemo(() => new ViewabilityTracker(), []);
  const getKeyRef = useRef(getKey);
  getKeyRef.current = getKey;

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewableItemToken<T>[] }) => {
      const keys: string[] = [];
      for (const token of viewableItems) {
        if (token.isViewable && token.item != null) {
          keys.push(getKeyRef.current(token.item));
        }
      }
      tracker.setVisibleKeys(keys);
    },
    [tracker],
  );

  return {
    tracker,
    viewabilityConfig: LIST_VIEWABILITY_CONFIG,
    onViewableItemsChanged,
  };
}

/**
 * Returns whether `itemKey` is currently viewable in its enclosing ListViewabilityProvider.
 * Outside a provider (e.g., detail galleries or small non-virtualized rows), defaults to `true`.
 */
export function useIsListItemVisible(itemKey?: string): boolean {
  const tracker = useContext(ViewabilityContext);
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (!tracker || !itemKey) return () => {};
      return tracker.subscribe(itemKey, onStoreChange);
    },
    [tracker, itemKey],
  );
  const getSnapshot = useCallback(() => {
    if (!tracker || !itemKey) return true;
    return tracker.isVisible(itemKey);
  }, [tracker, itemKey]);

  return useSyncExternalStore(subscribe, getSnapshot, () => true);
}
