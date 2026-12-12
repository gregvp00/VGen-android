import type { ArtistSummary, AvailabilityStatus } from '@vgen/sdk';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RADIUS } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

export function AvailabilityPill({ status }: { status: AvailabilityStatus }) {
  const { palette } = useTheme();
  if (status === 'UNKNOWN') return null;

  const bg =
    status === 'OPEN'
      ? palette.openBg
      : status === 'WAITLIST'
        ? palette.waitlistBg
        : palette.closedBg;
  const color =
    status === 'OPEN'
      ? palette.openText
      : status === 'WAITLIST'
        ? palette.waitlistText
        : palette.closedText;

  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text style={[styles.pillText, { color }]}>{status}</Text>
    </View>
  );
}

export function SalePill({ discountPercent }: { discountPercent?: number | null }) {
  const { palette } = useTheme();
  return (
    <View style={[styles.pill, { backgroundColor: palette.saleBg }]}>
      <Text style={[styles.pillText, { color: palette.saleText }]}>
        {discountPercent ? `${discountPercent}% OFF` : 'SALE'}
      </Text>
    </View>
  );
}

export function ArtistBadgeRow({ artist }: { artist: ArtistSummary }) {
  const { palette } = useTheme();
  return (
    <View style={styles.badgeRow}>
      {artist.isVerified && (
        <Ionicons name="checkmark-circle" size={14} color={palette.verified} />
      )}
      {artist.isStarSeller && (
        <Ionicons name="sparkles" size={13} color={palette.starSeller} />
      )}
      {artist.isStudio && (
        <View style={[styles.studioTag, { borderColor: palette.border }]}>
          <Text style={[styles.studioText, { color: palette.textSecondary }]}>STUDIO</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
    alignSelf: 'flex-start',
  },
  pillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  studioTag: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  studioText: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
});
