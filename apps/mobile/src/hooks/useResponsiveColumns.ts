import { useWindowDimensions } from 'react-native';

/**
 * Phase 4 responsive column helper for Android phones, foldables, and tablets.
 */
export function useResponsiveColumns(): number {
  const { width } = useWindowDimensions();
  if (width >= 960) return 4;
  if (width >= 640) return 3;
  return 2;
}
