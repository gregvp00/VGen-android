import {
  isVideoMediaUrl,
  POPULAR_DISCOVERY_TAGS,
  vgenUrls,
  type ArtistDirectoryCard,
  type FeedSort,
} from '@vgen/sdk';
import { Ionicons } from '@expo/vector-icons';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AutoplayVideo } from '../../src/components/AutoplayVideo';
import { DriftFallbackBanner } from '../../src/components/DriftFallbackBanner';
import { ScrollToTopButton } from '../../src/components/ScrollToTopButton';
import { ArtistBadgeRow, AvailabilityPill } from '../../src/components/StatusPill';
import { useResponsiveColumns } from '../../src/hooks/useResponsiveColumns';
import { useArtistDirectory, useSearchAutocomplete } from '../../src/hooks/useVGenQueries';
import { ListViewabilityProvider, useListViewability } from '../../src/media/viewability';
import { usePreferences } from '../../src/store/preferences';
import { RADIUS, SPACING } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/ThemeProvider';

const artistKeyExtractor = (item: ArtistDirectoryCard) => item.artist.handle;

export default function ArtistsScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const numColumns = useResponsiveColumns();
  const { showMature, isBookmarked, toggleBookmark } = usePreferences();

  const [searchText, setSearchText] = useState('');
  const [sort, setSort] = useState<FeedSort>('trending');
  const [verifiedOnly, setVerifiedOnly] = useState(true);
  const [openOnly, setOpenOnly] = useState(false);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const listRef = useRef<FlashListRef<ArtistDirectoryCard>>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const showScrollTopRef = useRef(false);

  const autoQuery = useSearchAutocomplete(searchText);
  const directoryQuery = useArtistDirectory({
    sort,
    verifiedOnly,
    openOnly,
    tag: activeTag,
  });

  const artists = useMemo<readonly ArtistDirectoryCard[]>(() => {
    const pages = directoryQuery.data?.pages ?? [];
    const seen = new Set<string>();
    const out: ArtistDirectoryCard[] = [];
    for (const page of pages) {
      for (const item of page.items) {
        const key = item.artist.handle.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(item);
      }
    }
    return out;
  }, [directoryQuery.data]);

  const viewability = useListViewability<ArtistDirectoryCard>(artistKeyExtractor);

  const handleOpenArtist = useCallback(
    (handle: string) => {
      router.push({ pathname: '/artist/[handle]', params: { handle } });
    },
    [router],
  );

  const handleToggleArtistBookmark = useCallback(
    (item: ArtistDirectoryCard) => {
      toggleBookmark({
        id: item.artist.handle,
        kind: 'artist',
        handle: item.artist.handle,
        title: item.artist.displayName,
        subtitle: `@${item.artist.handle}`,
        imageUrl: item.artist.avatarUrl ?? item.featuredArtworkUrl,
        canonicalUrl: item.canonicalUrl,
      });
    },
    [toggleBookmark],
  );

  const handleScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    if (y > 420 && !showScrollTopRef.current) {
      showScrollTopRef.current = true;
      setShowScrollTop(true);
    } else if (y < 260 && showScrollTopRef.current) {
      showScrollTopRef.current = false;
      setShowScrollTop(false);
    }
  }, []);

  const handleRefresh = useCallback(() => {
    void directoryQuery.refetch();
  }, [directoryQuery.refetch]);

  const handleEndReached = useCallback(() => {
    if (directoryQuery.hasNextPage && !directoryQuery.isFetchingNextPage) {
      void directoryQuery.fetchNextPage();
    }
  }, [directoryQuery.hasNextPage, directoryQuery.isFetchingNextPage, directoryQuery.fetchNextPage]);

  const renderItem = useCallback(
    ({ item }: { item: ArtistDirectoryCard }) => (
      <ArtistMasonryCard
        item={item}
        showMature={showMature}
        saved={isBookmarked('artist', item.artist.handle)}
        onToggleBookmark={handleToggleArtistBookmark}
        onPressArtist={handleOpenArtist}
      />
    ),
    [handleOpenArtist, handleToggleArtistBookmark, isBookmarked, showMature],
  );

  const showInstantUsers = searchText.trim().length >= 2;

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (searchText.length > 0) {
          setSearchText('');
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, [searchText]),
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={['top']}>
      <View style={styles.topBar}>
        <Text style={[styles.heading, { color: palette.text }]}>Artists+</Text>
        <Text style={[styles.subheading, { color: palette.textMuted }]}>
          Uncropped artwork gallery of human creators on VGen
        </Text>
      </View>

      {/* Inline Artist Search */}
      <View style={styles.searchWrap}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Ionicons name="search" size={16} color={palette.textMuted} />
          <TextInput
            value={searchText}
            onChangeText={setSearchText}
            placeholder="Find an @artist by name or handle..."
            placeholderTextColor={palette.textMuted}
            style={[styles.searchInput, { color: palette.text }]}
            returnKeyType="search"
          />
          {searchText.length > 0 && (
            <Pressable onPress={() => setSearchText('')}>
              <Ionicons name="close-circle" size={17} color={palette.textMuted} />
            </Pressable>
          )}
        </View>
      </View>

      {showInstantUsers ? (
        <ScrollView contentContainerStyle={styles.searchResults} keyboardShouldPersistTaps="handled">
          {autoQuery.isLoading ? (
            <View style={styles.center}>
              <ActivityIndicator color={palette.accent} />
            </View>
          ) : autoQuery.data && autoQuery.data.users.length > 0 ? (
            autoQuery.data.users.map((user) => (
              <Pressable
                key={user.handle}
                onPress={() => handleOpenArtist(user.handle)}
                style={[
                  styles.searchUserRow,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                {user.avatarUrl ? (
                  <Image
                    source={{ uri: user.avatarUrl }}
                    style={styles.searchAvatar}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    allowDownscaling
                  />
                ) : (
                  <View
                    style={[styles.searchAvatar, { backgroundColor: palette.surfaceElevated }]}
                  />
                )}
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={[styles.cardName, { color: palette.text }]}>
                      {user.displayName}
                    </Text>
                    <ArtistBadgeRow artist={user} />
                  </View>
                  <Text style={[styles.cardHandle, { color: palette.textMuted }]}>
                    @{user.handle}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
              </Pressable>
            ))
          ) : (
            <View style={styles.center}>
              <Text style={{ color: palette.textMuted }}>
                No artists matched &quot;{searchText.trim()}&quot;.
              </Text>
            </View>
          )}
        </ScrollView>
      ) : (
        <>
          <View style={styles.filtersContainer}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {(['trending', 'random', 'latest'] as const).map((tab) => {
                const active = sort === tab;
                return (
                  <Pressable
                    key={tab}
                    onPress={() => setSort(tab)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? palette.accent : palette.surface,
                        borderColor: active ? palette.accent : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? palette.accentText : palette.textSecondary },
                      ]}
                    >
                      {tab.charAt(0).toUpperCase() + tab.slice(1)}
                    </Text>
                  </Pressable>
                );
              })}

              <Pressable
                onPress={() => setVerifiedOnly((v) => !v)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: verifiedOnly ? palette.primary : palette.surface,
                    borderColor: verifiedOnly ? palette.primary : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: verifiedOnly ? palette.primaryText : palette.textSecondary },
                  ]}
                >
                  {verifiedOnly ? 'Verified' : 'Everyone'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setOpenOnly((v) => !v)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: openOnly ? palette.openBg : palette.surface,
                    borderColor: openOnly ? palette.openBg : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: openOnly ? palette.openText : palette.textSecondary },
                  ]}
                >
                  OPEN
                </Text>
              </Pressable>
            </ScrollView>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {POPULAR_DISCOVERY_TAGS.map((tag) => {
                const active = activeTag === tag;
                return (
                  <Pressable
                    key={tag}
                    onPress={() => setActiveTag(active ? null : tag)}
                    style={[
                      styles.tagChip,
                      {
                        backgroundColor: active ? palette.surfacePressed : palette.surface,
                        borderColor: active ? palette.accent : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tagText,
                        { color: active ? palette.accent : palette.textSecondary },
                      ]}
                    >
                      #{tag}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {directoryQuery.isError && artists.length === 0 ? (
            <DriftFallbackBanner
              error={directoryQuery.error}
              fallbackUrl={vgenUrls.artists()}
              onRetry={handleRefresh}
            />
          ) : (
            <ListViewabilityProvider tracker={viewability.tracker}>
              <FlashList
                ref={listRef}
                data={artists}
                numColumns={numColumns}
                masonry
                keyExtractor={artistKeyExtractor}
                drawDistance={500}
                viewabilityConfig={viewability.viewabilityConfig}
                onViewableItemsChanged={viewability.onViewableItemsChanged}
                contentContainerStyle={styles.listContent}
                onScroll={handleScroll}
                scrollEventThrottle={32}
                refreshControl={
                  <RefreshControl
                    refreshing={directoryQuery.isRefetching}
                    onRefresh={handleRefresh}
                    tintColor={palette.accent}
                  />
                }
                onEndReached={handleEndReached}
                onEndReachedThreshold={0.6}
                renderItem={renderItem}
                ListEmptyComponent={
                  directoryQuery.isLoading ? (
                    <View style={styles.center}>
                      <ActivityIndicator color={palette.accent} />
                    </View>
                  ) : (
                    <View style={styles.center}>
                      <Text style={{ color: palette.textMuted }}>
                        No artists found for these filters.
                      </Text>
                    </View>
                  )
                }
                ListFooterComponent={
                  directoryQuery.isFetchingNextPage ? (
                    <View style={styles.center}>
                      <ActivityIndicator color={palette.accent} />
                    </View>
                  ) : null
                }
              />
            </ListViewabilityProvider>
          )}
          <ScrollToTopButton
            visible={showScrollTop}
            onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
          />
        </>
      )}
    </SafeAreaView>
  );
}

const ArtistMasonryCard = React.memo(function ArtistMasonryCard({
  item,
  showMature,
  saved,
  onToggleBookmark,
  onPressArtist,
}: {
  readonly item: ArtistDirectoryCard;
  readonly showMature: boolean;
  readonly saved: boolean;
  readonly onToggleBookmark: (item: ArtistDirectoryCard) => void;
  readonly onPressArtist: (handle: string) => void;
}) {
  const { palette } = useTheme();
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    setRevealed(false);
  }, [item.artist.handle]);

  const shouldBlur = item.featuredArtworkMature && !showMature && !revealed;
  const isVideo = isVideoMediaUrl(item.featuredArtworkUrl);
  // Preserve natural artwork aspect ratio without cropping (clamp only extreme banner outliers).
  const aspectRatio =
    item.featuredArtworkWidth && item.featuredArtworkHeight
      ? Math.max(0.45, Math.min(2.2, item.featuredArtworkWidth / item.featuredArtworkHeight))
      : 1;

  const handlePress = useCallback(() => {
    onPressArtist(item.artist.handle);
  }, [item.artist.handle, onPressArtist]);

  const handleBookmark = useCallback(() => {
    onToggleBookmark(item);
  }, [item, onToggleBookmark]);

  return (
    <View style={styles.masonryCell}>
      <Pressable
        onPress={handlePress}
        style={[
          styles.artistCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View
          style={[
            styles.artWrap,
            { aspectRatio, backgroundColor: palette.surfaceElevated },
          ]}
        >
          {item.featuredArtworkUrl ? (
            isVideo ? (
              <AutoplayVideo
                uri={item.featuredArtworkUrl}
                contentFit="contain"
                viewabilityKey={item.artist.handle}
                blur={shouldBlur}
              />
            ) : (
              <Image
                source={{ uri: item.featuredArtworkUrl }}
                style={styles.artImage}
                contentFit="contain"
                cachePolicy="memory-disk"
                allowDownscaling
                autoplay
                blurRadius={shouldBlur ? 28 : 0}
                recyclingKey={item.artist.handle}
                transition={120}
              />
            )
          ) : null}

          {shouldBlur && (
            <Pressable
              onPress={() => setRevealed(true)}
              style={[styles.matureOverlay, { backgroundColor: palette.overlay }]}
            >
              <Ionicons name="eye-off-outline" size={20} color="#FFFFFF" />
              <Text style={styles.matureText}>Mature 18+</Text>
              <Text style={styles.matureSubtext}>Tap to reveal</Text>
            </Pressable>
          )}

          <View style={styles.bannerTopLeft}>
            <AvailabilityPill status={item.availability} />
          </View>

          <Pressable hitSlop={8} onPress={handleBookmark} style={styles.bookmarkBtn}>
            <Ionicons
              name={saved ? 'bookmark' : 'bookmark-outline'}
              size={15}
              color={saved ? palette.accent : '#FFFFFF'}
            />
          </Pressable>
        </View>

        <View style={styles.cardBody}>
          <View style={styles.profileRow}>
            {item.artist.avatarUrl ? (
              <Image
                source={{ uri: item.artist.avatarUrl }}
                style={styles.cardAvatar}
                contentFit="cover"
                cachePolicy="memory-disk"
                allowDownscaling
              />
            ) : (
              <View style={[styles.cardAvatar, { backgroundColor: palette.surfaceElevated }]} />
            )}
            <View style={{ flex: 1 }}>
              <View style={styles.nameRow}>
                <Text numberOfLines={1} style={[styles.cardName, { color: palette.text }]}>
                  {item.artist.displayName}
                </Text>
                <ArtistBadgeRow artist={item.artist} />
              </View>
              <Text numberOfLines={1} style={[styles.cardHandle, { color: palette.textMuted }]}>
                @{item.artist.handle}
              </Text>
            </View>
          </View>

          {item.tags.length > 0 && (
            <View style={styles.cardTags}>
              {item.tags.slice(0, 2).map((t) => (
                <View
                  key={t}
                  style={[
                    styles.miniTag,
                    {
                      backgroundColor: palette.surfaceElevated,
                      borderColor: palette.border,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[styles.miniTagText, { color: palette.textSecondary }]}
                  >
                    #{t}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  heading: { fontSize: 22, fontWeight: '900' },
  subheading: { fontSize: 12, marginTop: 2 },
  searchWrap: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.xs },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
    height: 42,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  searchInput: { flex: 1, fontSize: 14 },
  searchResults: { padding: SPACING.md, gap: SPACING.sm, paddingBottom: SPACING.xxl },
  searchUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  searchAvatar: { width: 42, height: 42, borderRadius: RADIUS.pill },
  filtersContainer: { paddingBottom: SPACING.sm, gap: 6 },
  chipRow: { paddingHorizontal: SPACING.md, gap: 8 },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  chipText: { fontSize: 12, fontWeight: '700' },
  tagChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  tagText: { fontSize: 11, fontWeight: '600' },
  listContent: { paddingHorizontal: 7, paddingBottom: SPACING.xxl },
  masonryCell: { paddingHorizontal: 5, flex: 1 },
  artistCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: SPACING.md,
  },
  artWrap: { width: '100%', position: 'relative' },
  artImage: { width: '100%', height: '100%' },
  matureOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.sm,
    gap: 4,
  },
  matureText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  matureSubtext: { color: '#E2E8F0', fontSize: 11 },
  bannerTopLeft: { position: 'absolute', top: 8, left: 8 },
  bookmarkBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(15, 16, 26, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { padding: 10, gap: 6 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardAvatar: { width: 28, height: 28, borderRadius: RADIUS.pill },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cardName: { fontSize: 13, fontWeight: '800', flexShrink: 1 },
  cardHandle: { fontSize: 11 },
  cardTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  miniTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  miniTagText: { fontSize: 10, fontWeight: '600' },
  center: { paddingVertical: SPACING.xxl, alignItems: 'center' },
});
