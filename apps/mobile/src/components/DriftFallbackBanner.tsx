import { isVGenError } from '@vgen/sdk';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { RADIUS, SPACING } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { openInVGenBrowser } from '../utils/openWeb';

interface DriftFallbackBannerProps {
  readonly error: unknown;
  readonly fallbackUrl: string;
  readonly onRetry?: () => void;
}

export function DriftFallbackBanner({ error, fallbackUrl, onRetry }: DriftFallbackBannerProps) {
  const { palette } = useTheme();

  const vgenErr = isVGenError(error) ? error : null;
  const targetUrl = vgenErr?.canonicalUrl ?? fallbackUrl;

  let title = 'Unable to load from VGen';
  let subtitle =
    error instanceof Error ? error.message : 'Something went wrong while contacting VGen.';

  if (vgenErr?.code === 'BOT_CHALLENGE') {
    title = 'Human Verification Required';
    subtitle = 'VGen requested a verification check for this page. Open it directly in your browser.';
  } else if (vgenErr?.code === 'PARSE_DRIFT') {
    title = 'Page Layout Updated on VGen';
    subtitle =
      'VGen updated this page format. You can still view it immediately in your browser while the SDK parser is updated.';
  } else if (vgenErr?.code === 'RATE_LIMIT') {
    title = 'Slow Down a Moment';
    subtitle = 'VGen temporarily rate-limited requests. Wait a few seconds and retry.';
  } else if (vgenErr?.code === 'NOT_FOUND') {
    title = 'Not Found on VGen';
    subtitle = 'This artist, service, or listing may have been renamed or removed.';
  }

  return (
    <View style={[styles.container, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <Ionicons name="alert-circle-outline" size={32} color={palette.waitlistBg} />
      <Text style={[styles.title, { color: palette.text }]}>{title}</Text>
      <Text style={[styles.subtitle, { color: palette.textSecondary }]}>{subtitle}</Text>
      <View style={styles.actions}>
        {onRetry && vgenErr?.code !== 'BOT_CHALLENGE' && vgenErr?.code !== 'NOT_FOUND' && (
          <Pressable
            onPress={onRetry}
            style={[styles.button, { backgroundColor: palette.surfaceElevated, borderColor: palette.border }]}
          >
            <Ionicons name="refresh" size={16} color={palette.text} />
            <Text style={[styles.buttonText, { color: palette.text }]}>Retry</Text>
          </Pressable>
        )}
        <Pressable
          onPress={() => openInVGenBrowser(targetUrl)}
          style={[styles.button, { backgroundColor: palette.accent }]}
        >
          <Ionicons name="open-outline" size={16} color={palette.accentText} />
          <Text style={[styles.buttonText, { color: palette.accentText }]}>Open on VGen</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    margin: SPACING.lg,
    padding: SPACING.xl,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  buttonText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
