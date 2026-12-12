import {
  COMMISSION_CATEGORIES,
  POPULAR_DISCOVERY_TAGS,
  vgenUrls,
  type FeedSort,
  type ProductCard,
  type ServiceCard,
  type ShowcaseCard,
} from '@vgen/sdk';
import { Ionicons } from '@expo/vector-icons';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProductCardView, ServiceCardView, ShowcaseCardView } from '../../src/components/Cards';
import { DriftFallbackBanner } from '../../src/components/DriftFallbackBanner';
import { ScrollToTopButton } from '../../src/components/ScrollToTopButton';
import { useResponsiveColumns } from '../../src/hooks/useResponsiveColumns';
import {
  useExchangeRates,
  useHomeSnapshot,
  useNotifications,
  useShowcaseFeed,
} from '../../src/hooks/useVGenQueries';
import { ListViewabilityProvider, useListViewability } from '../../src/media/viewability';
import { useAuth, useMoneyFormatter } from '../../src/sdk/VGenClientProvider';
import { RADIUS, SPACING } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/ThemeProvider';

const showcaseKeyExtractor = (item: ShowcaseCard) => item.id;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const VGEN_TITLE_LOGO = require('../../assets/vgen-title-logo.png');

export default function ExploreScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const numColumns = useResponsiveColumns();
  const { isSignedIn } = useAuth();
  const listRef = useRef<FlashListRef<ShowcaseCard>>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const showScrollTopRef = useRef(false);
  const [sort, setSort] = useState<FeedSort>('trending');
  const [commissionsOnly, setCommissionsOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(true);
  const [openOnly, setOpenOnly] = useState(false);
  const [activeTag, setActiveTag] = useState<string | null>(null);

  const { data: rates } = useExchangeRates();
  const formatPrice = useMoneyFormatter(rates);
  const notifsQuery = useNotifications('ALL');
  const refetchNotifsRef = useRef(notifsQuery.refetch);
  refetchNotifsRef.current = notifsQuery.refetch;
  const unreadCount = useMemo(
    () => (isSignedIn ? (notifsQuery.data ?? []).filter((n) => !n.isRead).length : 0),
    [isSignedIn, notifsQuery.data],
  );
  const homeQuery = useHomeSnapshot();

  useFocusEffect(
    useCallback(() => {
      if (isSignedIn) {
        void refetchNotifsRef.current();
      }
    }, [isSignedIn]),
  );

  useEffect(() => {
    if (!isSignedIn) return;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refetchNotifsRef.current();
      }
    });
    return () => sub.remove();
  }, [isSignedIn]);

  const feedQuery = useShowcaseFeed({
    sort,
    showOnlyCommissions: commissionsOnly,
    showOnlyVerified: verifiedOnly,
    availability: openOnly ? 'OPEN' : null,
    tag: activeTag,
  });

  const showcases = useMemo<readonly ShowcaseCard[]>(() => {
    const pages = feedQuery.data?.pages ?? [];
    const merged = pages.flatMap((p) => p.items);
    if (merged.length > 0) return merged;
    return homeQuery.data?.initialShowcases ?? [];
  }, [feedQuery.data, homeQuery.data]);

  const viewability = useListViewability<ShowcaseCard>(showcaseKeyExtractor);

  const handleRefresh = useCallback(() => {
    void homeQuery.refetch();
    void feedQuery.refetch();
    if (isSignedIn) {
      void refetchNotifsRef.current();
    }
  }, [feedQuery.refetch, homeQuery.refetch, isSignedIn]);

  const handleOpenService = useCallback(
    (svc: ServiceCard) => {
      router.push({
        pathname: '/service/[handle]/[slug]/[id]',
        params: { handle: svc.artist.handle, slug: svc.slug, id: svc.id },
      });
    },
    [router],
  );

  const handleOpenProduct = useCallback(
    (prod: ProductCard) => {
      router.push({
        pathname: '/product/[handle]/[slug]/[id]',
        params: { handle: prod.seller.handle, slug: prod.slug, id: prod.id },
      });
    },
    [router],
  );

  const handleOpenShowcase = useCallback(
    (item: ShowcaseCard) => {
      router.push({
        pathname: '/showcase/[handle]/[slug]/[id]',
        params: { handle: item.artist.handle, slug: item.slug, id: item.id },
      });
    },
    [router],
  );

  const handleOpenArtist = useCallback(
    (handle: string) => {
      router.push({ pathname: '/artist/[handle]', params: { handle } });
    },
    [router],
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

  const handleEndReached = useCallback(() => {
    if (feedQuery.hasNextPage && !feedQuery.isFetchingNextPage) {
      void feedQuery.fetchNextPage();
    }
  }, [feedQuery.hasNextPage, feedQuery.isFetchingNextPage, feedQuery.fetchNextPage]);

  const renderShowcaseItem = useCallback(
    ({ item }: { item: ShowcaseCard }) => (
      <View style={styles.masonryCell}>
        <ShowcaseCardView
          item={item}
          viewabilityKey={item.id}
          onPressItem={handleOpenShowcase}
          onPressArtistHandle={handleOpenArtist}
        />
      </View>
    ),
    [handleOpenArtist, handleOpenShowcase],
  );

  const featuredServices = useMemo(
    () => (homeQuery.data?.featuredServices ?? []).slice(0, 10),
    [homeQuery.data?.featuredServices],
  );
  const featuredProducts = useMemo(
    () => (homeQuery.data?.featuredProducts ?? []).slice(0, 10),
    [homeQuery.data?.featuredProducts],
  );

  const headerVideosActive = !showScrollTop;

  const headerElement = useMemo(
    () => (
      <View style={styles.headerBlock}>
        <Pressable
          onPress={() => router.push('/search')}
          style={[
            styles.searchBar,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Ionicons name="search-outline" size={18} color={palette.textMuted} />
          <Text style={[styles.searchPlaceholder, { color: palette.textMuted }]}>
            Search for a service, tag, or artist...
          </Text>
        </Pressable>

        {/* Commission Categories */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Commission Categories</Text>
          <Pressable onPress={() => router.push('/commissions')}>
            <Text style={[styles.sectionLink, { color: palette.accent }]}>See all</Text>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalRow}
        >
          {COMMISSION_CATEGORIES.map((cat) => (
            <Pressable
              key={cat.slug}
              onPress={() =>
                router.push({ pathname: '/commissions', params: { category: cat.slug } })
              }
              style={[
                styles.categoryChip,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View style={[styles.catDot, { backgroundColor: cat.accentColor }]} />
              <Text style={[styles.categoryChipText, { color: palette.text }]}>{cat.label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Featured Services Carousel */}
        {featuredServices.length > 0 && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>Featured Services</Text>
              <Pressable onPress={() => router.push('/commissions')}>
                <Text style={[styles.sectionLink, { color: palette.accent }]}>Browse</Text>
              </Pressable>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalRow}
            >
              {featuredServices.map((svc) => (
                <ServiceCardView
                  key={svc.id}
                  item={svc}
                  compact
                  videoActive={headerVideosActive}
                  priceLabel={formatPrice(svc.price)}
                  originalPriceLabel={svc.originalPrice ? formatPrice(svc.originalPrice) : null}
                  onPressItem={handleOpenService}
                  onPressArtistHandle={handleOpenArtist}
                />
              ))}
            </ScrollView>
          </>
        )}

        {/* Featured Digital Shop Carousel */}
        {featuredProducts.length > 0 && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                Shop Digital Products
              </Text>
              <Pressable onPress={() => router.push('/shop')}>
                <Text style={[styles.sectionLink, { color: palette.accent }]}>Browse</Text>
              </Pressable>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalRow}
            >
              {featuredProducts.map((prod) => (
                <ProductCardView
                  key={prod.id}
                  item={prod}
                  compact
                  videoActive={headerVideosActive}
                  priceLabel={formatPrice(prod.price)}
                  originalPriceLabel={prod.originalPrice ? formatPrice(prod.originalPrice) : null}
                  onPressItem={handleOpenProduct}
                  onPressSellerHandle={handleOpenArtist}
                />
              ))}
            </ScrollView>
          </>
        )}

        {/* Discovery Showcase Feed Controls */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Discover Human Artists+
          </Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {(['trending', 'random', 'latest'] as const).map((tab) => {
            const active = sort === tab;
            return (
              <Pressable
                key={tab}
                onPress={() => setSort(tab)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? palette.accent : palette.surface,
                    borderColor: active ? palette.accent : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterPillText,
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
              styles.filterPill,
              {
                backgroundColor: verifiedOnly ? palette.primary : palette.surface,
                borderColor: verifiedOnly ? palette.primary : palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.filterPillText,
                { color: verifiedOnly ? palette.primaryText : palette.textSecondary },
              ]}
            >
              {verifiedOnly ? 'Verified' : 'Everyone'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setCommissionsOnly((v) => !v)}
            style={[
              styles.filterPill,
              {
                backgroundColor: commissionsOnly ? palette.primary : palette.surface,
                borderColor: commissionsOnly ? palette.primary : palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.filterPillText,
                { color: commissionsOnly ? palette.primaryText : palette.textSecondary },
              ]}
            >
              Commissions
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setOpenOnly((v) => !v)}
            style={[
              styles.filterPill,
              {
                backgroundColor: openOnly ? palette.openBg : palette.surface,
                borderColor: openOnly ? palette.openBg : palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.filterPillText,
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
          contentContainerStyle={styles.filterRow}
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
                    styles.tagChipText,
                    { color: active ? palette.accent : palette.textSecondary },
                  ]}
                >
                  #{tag}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {feedQuery.isError && showcases.length === 0 && (
          <DriftFallbackBanner
            error={feedQuery.error}
            fallbackUrl={vgenUrls.home()}
            onRetry={handleRefresh}
          />
        )}
      </View>
    ),
    [
      activeTag,
      commissionsOnly,
      featuredProducts,
      featuredServices,
      feedQuery.error,
      feedQuery.isError,
      formatPrice,
      handleOpenArtist,
      handleOpenProduct,
      handleOpenService,
      handleRefresh,
      headerVideosActive,
      openOnly,
      palette,
      router,
      showcases.length,
      sort,
      verifiedOnly,
    ],
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={['top']}>
      {/* Fixed Brand Row + Notifications CTA (outside FlashList so taps & unread highlights always respond immediately) */}
      <View style={[styles.brandRow, styles.topHeaderPad]}>
        <View style={styles.brandLeft}>
          <Image
            source={VGEN_TITLE_LOGO}
            style={styles.brandLogo}
            contentFit="contain"
            accessibilityRole="header"
            accessibilityLabel="VGen"
          />
          <Text style={[styles.brandSubtitle, { color: palette.textMuted }]}>
            For the love of human creativity
          </Text>
        </View>
        <Pressable
          onPress={() => router.push('/notifications' as Href)}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={
            unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'
          }
          style={({ pressed }) => [
            unreadCount > 0 ? styles.notifPillBtn : styles.notifIconBtn,
            {
              backgroundColor: unreadCount > 0 ? palette.accent : palette.surface,
              borderColor: unreadCount > 0 ? palette.accent : palette.border,
              opacity: pressed ? 0.86 : 1,
            },
          ]}
        >
          <Ionicons
            name={unreadCount > 0 ? 'notifications' : 'notifications-outline'}
            size={19}
            color={unreadCount > 0 ? palette.accentText : palette.text}
          />
          {unreadCount > 0 && (
            <Text style={[styles.notifCountText, { color: palette.accentText }]}>
              {unreadCount > 99 ? '99+' : unreadCount}
            </Text>
          )}
        </Pressable>
      </View>

      <ListViewabilityProvider tracker={viewability.tracker}>
        <FlashList
          ref={listRef}
          data={showcases}
          numColumns={numColumns}
          masonry
          keyExtractor={showcaseKeyExtractor}
          drawDistance={500}
          viewabilityConfig={viewability.viewabilityConfig}
          onViewableItemsChanged={viewability.onViewableItemsChanged}
          ListHeaderComponent={headerElement}
          contentContainerStyle={styles.listContent}
          onScroll={handleScroll}
          scrollEventThrottle={32}
          refreshControl={
            <RefreshControl
              refreshing={feedQuery.isRefetching || homeQuery.isRefetching}
              onRefresh={handleRefresh}
              tintColor={palette.accent}
            />
          }
          onEndReached={handleEndReached}
          onEndReachedThreshold={0.6}
          renderItem={renderShowcaseItem}
          ListFooterComponent={
            feedQuery.isLoading || feedQuery.isFetchingNextPage ? (
              <View style={styles.loaderBox}>
                <ActivityIndicator color={palette.accent} />
              </View>
            ) : null
          }
        />
      </ListViewabilityProvider>
      <ScrollToTopButton
        visible={showScrollTop}
        onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.xxl,
  },
  headerBlock: {
    marginBottom: SPACING.sm,
  },
  topHeaderPad: {
    paddingHorizontal: SPACING.md,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.sm,
  },
  brandLeft: {
    alignItems: 'flex-start',
  },
  brandLogo: {
    width: 112,
    height: 52,
    marginLeft: -4,
    marginBottom: -4,
  },
  brandSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  notifIconBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 40,
    minWidth: 58,
    paddingHorizontal: 13,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
  },
  notifCountText: {
    fontSize: 14,
    fontWeight: '900',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    marginBottom: SPACING.md,
  },
  searchPlaceholder: {
    fontSize: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.md,
    marginBottom: SPACING.sm,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  sectionLink: {
    fontSize: 13,
    fontWeight: '700',
  },
  horizontalRow: {
    gap: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  catDot: {
    width: 10,
    height: 10,
    borderRadius: RADIUS.pill,
  },
  categoryChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  filterRow: {
    gap: 8,
    paddingVertical: 5,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  tagChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  tagChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  masonryCell: {
    paddingHorizontal: 5,
    flex: 1,
  },
  loaderBox: {
    paddingVertical: SPACING.xl,
    alignItems: 'center',
  },
});
