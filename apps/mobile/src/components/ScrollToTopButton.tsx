import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { RADIUS } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

interface ScrollToTopButtonProps {
  readonly visible: boolean;
  readonly onPress: () => void;
  readonly bottomOffset?: number;
}

/**
 * Compact floating action button that appears after scrolling down
 * and smoothly returns the user to the very top of the feed.
 */
export function ScrollToTopButton({
  visible,
  onPress,
  bottomOffset = 18,
}: ScrollToTopButtonProps) {
  const { palette } = useTheme();

  if (!visible) return null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Scroll to top"
      hitSlop={6}
      style={({ pressed }) => [
        styles.button,
        {
          bottom: bottomOffset,
          backgroundColor: palette.surfaceElevated,
          borderColor: palette.accent,
          opacity: pressed ? 0.85 : 0.96,
        },
      ]}
    >
      <Ionicons name="arrow-up" size={20} color={palette.accent} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    right: 16,
    width: 42,
    height: 42,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.28,
    shadowRadius: 6,
    zIndex: 40,
  },
});
