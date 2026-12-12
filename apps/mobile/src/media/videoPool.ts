import { useEffect, useSyncExternalStore } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

export type VideoSlotPriority = 'normal' | 'high';

interface SlotRequest {
  readonly id: string;
  priority: VideoSlotPriority;
  order: number;
}

const MAX_CONCURRENT_PLAYERS = 4;

class VideoPlaybackPool {
  private readonly requests = new Map<string, SlotRequest>();
  private readonly granted = new Set<string>();
  private readonly listeners = new Map<string, Set<() => void>>();
  private appActive = AppState.currentState === 'active';
  private seq = 0;
  private initialized = false;

  private ensureAppStateListener() {
    if (this.initialized) return;
    this.initialized = true;
    AppState.addEventListener('change', (nextState: AppStateStatus) => {
      const nextActive = nextState === 'active';
      if (nextActive !== this.appActive) {
        this.appActive = nextActive;
        this.recompute();
      }
    });
  }

  request(id: string, priority: VideoSlotPriority) {
    this.ensureAppStateListener();
    const existing = this.requests.get(id);
    if (existing) {
      if (existing.priority !== priority) {
        existing.priority = priority;
        existing.order = ++this.seq;
        this.recompute();
      }
      return;
    }
    this.requests.set(id, { id, priority, order: ++this.seq });
    this.recompute();
  }

  release(id: string) {
    if (!this.requests.delete(id)) return;
    this.recompute();
  }

  isGranted(id: string): boolean {
    return this.granted.has(id);
  }

  subscribe(id: string, listener: () => void): () => void {
    let set = this.listeners.get(id);
    if (!set) {
      set = new Set();
      this.listeners.set(id, set);
    }
    set.add(listener);
    return () => {
      const current = this.listeners.get(id);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) {
        this.listeners.delete(id);
      }
    };
  }

  private recompute() {
    const nextGranted = new Set<string>();

    if (this.appActive && this.requests.size > 0) {
      const all = Array.from(this.requests.values());
      const high = all
        .filter((r) => r.priority === 'high')
        .sort((a, b) => b.order - a.order);
      for (const req of high) {
        if (nextGranted.size >= MAX_CONCURRENT_PLAYERS) break;
        nextGranted.add(req.id);
      }

      if (nextGranted.size < MAX_CONCURRENT_PLAYERS) {
        const normal = all.filter((r) => r.priority === 'normal');
        // Keep currently playing visible normal slots first to avoid flicker while scrolling.
        const stable = normal
          .filter((r) => this.granted.has(r.id))
          .sort((a, b) => b.order - a.order);
        const newcomers = normal
          .filter((r) => !this.granted.has(r.id))
          .sort((a, b) => b.order - a.order);

        for (const req of [...stable, ...newcomers]) {
          if (nextGranted.size >= MAX_CONCURRENT_PLAYERS) break;
          nextGranted.add(req.id);
        }
      }
    }

    const changed = new Set<string>();
    for (const id of this.granted) {
      if (!nextGranted.has(id)) changed.add(id);
    }
    for (const id of nextGranted) {
      if (!this.granted.has(id)) changed.add(id);
    }

    if (changed.size === 0) return;

    this.granted.clear();
    for (const id of nextGranted) {
      this.granted.add(id);
    }

    for (const id of changed) {
      const set = this.listeners.get(id);
      if (set) {
        for (const fn of set) fn();
      }
    }
  }
}

export const videoPool = new VideoPlaybackPool();

/**
 * Acquires a bounded ExoPlayer slot while `wantsPlayback` is true and the app is foregrounded.
 * Only notifies the specific component whose slot status changes (zero tree-wide re-renders).
 */
export function useVideoSlot(
  slotId: string,
  wantsPlayback: boolean,
  priority: VideoSlotPriority = 'normal',
): boolean {
  useEffect(() => {
    if (!wantsPlayback) {
      videoPool.release(slotId);
      return;
    }
    videoPool.request(slotId, priority);
    return () => {
      videoPool.release(slotId);
    };
  }, [slotId, wantsPlayback, priority]);

  return useSyncExternalStore(
    (onStoreChange) => videoPool.subscribe(slotId, onStoreChange),
    () => videoPool.isGranted(slotId),
    () => false,
  );
}
