import { isVideoMediaUrl, type ArtistReview } from '@vgen/sdk';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePreferences } from '../store/preferences';
import { RADIUS, SPACING } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { AutoplayVideo } from './AutoplayVideo';

interface ReviewsSectionProps {
  readonly title: string;
  readonly reviews: readonly ArtistReview[];
  readonly artistHandle?: string;
  readonly maxCollapsed?: number;
}

export function ReviewsSection({
  title,
  reviews,
  artistHandle,
  maxCollapsed = 3,
}: ReviewsSectionProps) {
  const { palette } = useTheme();
  const [expanded, setExpanded] = useState(false);

  if (reviews.length === 0) return null;

  const hasMore = reviews.length > maxCollapsed;
  const visible = expanded ? reviews : reviews.slice(0, maxCollapsed);

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>
          {title} ({reviews.length})
        </Text>
      </View>

      {visible.map((rev) => (
        <ReviewCard key={rev.id} review={rev} artistHandle={artistHandle} />
      ))}

      {hasMore && (
        <Pressable
          onPress={() => setExpanded((prev) => !prev)}
          style={[
            styles.toggleFooter,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.toggleFooterText, { color: palette.accent }]}>
            {expanded
              ? `Show fewer reviews (top ${maxCollapsed})`
              : `Show ${reviews.length - maxCollapsed} more review${reviews.length - maxCollapsed === 1 ? '' : 's'}`}
          </Text>
          <Ionicons
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={16}
            color={palette.accent}
          />
        </Pressable>
      )}
    </View>
  );
}

function ReviewCard({
  review,
  artistHandle,
}: {
  readonly review: ArtistReview;
  readonly artistHandle?: string;
}) {
  const router = useRouter();
  const { palette } = useTheme();
  const { showMature } = usePreferences();
  const [revealed, setRevealed] = useState(false);

  const shouldBlur = Boolean(review.highlightIsMature) && !showMature && !revealed;
  const aspectRatio =
    review.highlightImageWidth && review.highlightImageHeight
      ? Math.max(0.65, Math.min(2.1, review.highlightImageWidth / review.highlightImageHeight))
      : 16 / 10;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: palette.surface, borderColor: palette.border },
      ]}
    >
      <View style={styles.cardHead}>
        <View style={styles.authorRow}>
          {review.authorAvatarUrl ? (
            <Image
              source={{ uri: review.authorAvatarUrl }}
              style={styles.avatar}
              contentFit="cover"
            />
          ) : (
            <View style={[styles.avatar, { backgroundColor: palette.surfaceElevated }]}>
              <Ionicons name="person" size={12} color={palette.textMuted} />
            </View>
          )}
          <Text numberOfLines={1} style={[styles.authorName, { color: palette.text }]}>
            {review.authorName}
          </Text>
        </View>
        <View style={styles.starRow}>
          <Ionicons name="star" size={13} color="#FBBF24" />
          <Text style={styles.starText}>{review.rating.toFixed(1)}</Text>
        </View>
      </View>

      {review.comment.length > 0 && (
        <Text style={[styles.comment, { color: palette.textSecondary }]}>{review.comment}</Text>
      )}

      {review.highlightImageUrl && (
        <Pressable
          onPress={() => {
            if (shouldBlur) {
              setRevealed(true);
            } else if (review.highlightShowcaseId && artistHandle) {
              router.push({
                pathname: '/showcase/[handle]/[slug]/[id]',
                params: {
                  handle: artistHandle,
                  slug: 'commission-highlight',
                  id: review.highlightShowcaseId,
                },
              });
            }
          }}
          style={[
            styles.highlightWrap,
            {
              aspectRatio,
              backgroundColor: palette.surfaceElevated,
              borderColor: palette.border,
            },
          ]}
        >
          {isVideoMediaUrl(review.highlightImageUrl) ? (
            <AutoplayVideo
              uri={review.highlightImageUrl}
              contentFit="contain"
              blur={shouldBlur}
            />
          ) : (
            <Image
              source={{ uri: review.highlightImageUrl }}
              style={styles.highlightImg}
              contentFit="contain"
              cachePolicy="memory-disk"
              autoplay
              blurRadius={shouldBlur ? 28 : 0}
              transition={120}
            />
          )}
          <View style={styles.highlightBadge}>
            <Ionicons name="sparkles" size={10} color="#B8FF2E" />
            <Text style={styles.highlightBadgeText}>Commissioned highlight</Text>
          </View>
          {shouldBlur && (
            <View style={[styles.matureGate, { backgroundColor: palette.overlay }]}>
              <Ionicons name="eye-off-outline" size={20} color="#FFFFFF" />
              <Text style={styles.matureText}>Mature 18+ · Tap to reveal</Text>
            </View>
          )}
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACING.sm, marginTop: SPACING.xs },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  card: {
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  avatar: {
    width: 24,
    height: 24,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorName: { fontSize: 14, fontWeight: '700', flexShrink: 1 },
  starRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  starText: { color: '#FBBF24', fontWeight: '700', fontSize: 12 },
  comment: { fontSize: 13, lineHeight: 20 },
  highlightWrap: {
    width: '100%',
    maxHeight: 260,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  highlightImg: { width: '100%', height: '100%' },
  highlightBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(15, 16, 26, 0.8)',
  },
  highlightBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  matureGate: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  matureText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  toggleFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  toggleFooterText: { fontSize: 13, fontWeight: '700' },
});
