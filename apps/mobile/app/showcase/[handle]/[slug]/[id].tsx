import { vgenUrls } from '@vgen/sdk';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { DriftFallbackBanner } from '../../../../src/components/DriftFallbackBanner';
import { MediaCarousel } from '../../../../src/components/MediaCarousel';
import { ArtistBadgeRow } from '../../../../src/components/StatusPill';
import { useShowcaseDetail } from '../../../../src/hooks/useVGenQueries';
import { usePreferences } from '../../../../src/store/preferences';
import { RADIUS, SPACING } from '../../../../src/theme/tokens';
import { useTheme } from '../../../../src/theme/ThemeProvider';
import { openInVGenBrowser } from '../../../../src/utils/openWeb';

const SCREEN_WIDTH = Dimensions.get('window').width;

export default function ShowcaseDetailScreen() {
  const params = useLocalSearchParams<{ handle: string; slug: string; id: string }>();
  const handle = params.handle ?? '';
  const slug = params.slug ?? '';
  const id = params.id ?? '';
  const router = useRouter();
  const { palette } = useTheme();
  const { showMature, isBookmarked, toggleBookmark } = usePreferences();
  const [revealed, setRevealed] = useState(false);

  const query = useShowcaseDetail(handle, slug, id);
  const showcase = query.data;
  const canonicalUrl = vgenUrls.canonicalShowcase(handle, slug, id);
  const saved = isBookmarked('showcase', id);

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <Stack.Screen
        options={{
          title: showcase?.title ?? 'Artwork',
          headerRight: () => (
            <View style={styles.headerActions}>
              {showcase && (
                <Pressable
                  hitSlop={8}
                  onPress={() =>
                    toggleBookmark({
                      id: showcase.id,
                      kind: 'showcase',
                      handle: showcase.artist.handle,
                      slug: showcase.slug,
                      title: showcase.title,
                      subtitle: showcase.artist.displayName,
                      imageUrl:
                        showcase.media.kind === 'video'
                          ? showcase.media.url
                          : (showcase.media.thumbnailUrl ?? showcase.media.url),
                      canonicalUrl: showcase.canonicalUrl,
                    })
                  }
                >
                  <Ionicons
                    name={saved ? 'bookmark' : 'bookmark-outline'}
                    size={21}
                    color={saved ? palette.accent : palette.text}
                  />
                </Pressable>
              )}
              <Pressable hitSlop={8} onPress={() => openInVGenBrowser(canonicalUrl)}>
                <Ionicons name="open-outline" size={21} color={palette.text} />
              </Pressable>
            </View>
          ),
        }}
      />

      {query.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={palette.accent} size="large" />
        </View>
      ) : query.isError || !showcase ? (
        <DriftFallbackBanner
          error={query.error}
          fallbackUrl={canonicalUrl}
          onRetry={() => query.refetch()}
        />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {/* Artwork Gallery with Pagination Dots */}
          <MediaCarousel
            media={showcase.gallery.length > 0 ? showcase.gallery : [showcase.media]}
            height={420}
            variableHeight
            contentFit="contain"
            backgroundColor="#0B0C12"
            shouldBlur={showcase.isMature && !showMature && !revealed}
            onRevealMature={() => setRevealed(true)}
          />

          <View style={styles.body}>
            <View style={styles.titleRow}>
              <Text style={[styles.title, { color: palette.text }]}>{showcase.title}</Text>
              <View style={styles.likePill}>
                <Ionicons name="heart" size={16} color={palette.starSeller} />
                <Text style={[styles.likeCount, { color: palette.text }]}>
                  {showcase.likeCount}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/artist/[handle]',
                  params: { handle: showcase.artist.handle },
                })
              }
              style={[
                styles.artistCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              {showcase.artist.avatarUrl ? (
                <Image
                  source={{ uri: showcase.artist.avatarUrl }}
                  style={styles.avatar}
                  contentFit="cover"
                />
              ) : (
                <View style={[styles.avatar, { backgroundColor: palette.surfaceElevated }]} />
              )}
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={[styles.artistName, { color: palette.text }]}>
                    {showcase.artist.displayName}
                  </Text>
                  <ArtistBadgeRow artist={showcase.artist} />
                </View>
                <Text style={[styles.artistHandle, { color: palette.textMuted }]}>
                  @{showcase.artist.handle}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
            </Pressable>

            {showcase.description.length > 0 && (
              <Text style={[styles.desc, { color: palette.textSecondary }]}>
                {showcase.description}
              </Text>
            )}

            {showcase.tags.length > 0 && (
              <View style={styles.tagWrap}>
                {showcase.tags.map((tag) => (
                  <View
                    key={tag}
                    style={[
                      styles.tagChip,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.tagText, { color: palette.textSecondary }]}>#{tag}</Text>
                  </View>
                ))}
              </View>
            )}

            {showcase.linkedServiceUrl && (
              <Pressable
                onPress={() => openInVGenBrowser(showcase.linkedServiceUrl!)}
                style={[styles.ctaBtn, { backgroundColor: palette.accent }]}
              >
                <Text style={[styles.ctaText, { color: palette.accentText }]}>
                  View Linked Commission Service
                </Text>
                <Ionicons name="open-outline" size={16} color={palette.accentText} />
              </Pressable>
            )}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { paddingBottom: SPACING.xxl },
  artFrame: { height: 420, position: 'relative' },
  artImage: { width: '100%', height: '100%' },
  matureGate: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  matureTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  matureSub: { color: '#CBD5E1', fontSize: 13 },
  body: { padding: SPACING.lg, gap: SPACING.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { fontSize: 20, fontWeight: '900', flex: 1 },
  likePill: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  likeCount: { fontSize: 14, fontWeight: '700' },
  artistCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  avatar: { width: 44, height: 44, borderRadius: RADIUS.pill },
  artistName: { fontSize: 15, fontWeight: '700' },
  artistHandle: { fontSize: 12 },
  desc: { fontSize: 14, lineHeight: 21 },
  tagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tagChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  tagText: { fontSize: 12, fontWeight: '600' },
  ctaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: RADIUS.pill,
    marginTop: SPACING.sm,
  },
  ctaText: { fontSize: 14, fontWeight: '800' },
});
