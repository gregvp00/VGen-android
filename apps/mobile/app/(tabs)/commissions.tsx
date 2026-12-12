import {
  COMMISSION_CATEGORIES,
  vgenUrls,
  type AvailabilityStatus,
  type CatalogueSort,
  type ServiceCard,
} from '@vgen/sdk';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import { ServiceCardView } from '../../src/components/Cards';
import { DriftFallbackBanner } from '../../src/components/DriftFallbackBanner';
import { ScrollToTopButton } from '../../src/components/ScrollToTopButton';
import { useResponsiveColumns } from '../../src/hooks/useResponsiveColumns';
import { useCommissionsList, useExchangeRates } from '../../src/hooks/useVGenQueries';
import { ListViewabilityProvider, useListViewability } from '../../src/media/viewability';
import { useMoneyFormatter } from '../../src/sdk/VGenClientProvider';
import { RADIUS, SPACING } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/ThemeProvider';

const keyExtractor = (item: ServiceCard) => item.id;

export default function CommissionsScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const numColumns = useResponsiveColumns();
  const params = useLocalSearchParams<{ category?: string }>();
  const listRef = useRef<FlashListRef<ServiceCard>>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const showScrollTopRef = useRef(false);

  const [categorySlug, setCategorySlug] = useState<string | null>(params.category ?? null);
  const [sort, setSort] = useState<CatalogueSort>('trending');
  const [status, setStatus] = useState<Exclude<AvailabilityStatus, 'UNKNOWN'> | null>(null);
  const [onSale, setOnSale] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  useEffect(() => {
    if (typeof params.category === 'string') {
      setCategorySlug(params.category);
    }
  }, [params.category]);

  const { data: rates } = useExchangeRates();
  const formatPrice = useMoneyFormatter(rates);

  const query = useCommissionsList({
    categorySlug,
    sort,
    status,
    onSale,
    verifiedOnly,
  });

  const services = useMemo(
    () => (query.data?.pages ?? []).flatMap((p) => p.items),
    [query.data],
  );

  const viewability = useListViewability<ServiceCard>(keyExtractor);

  const handleOpenService = useCallback(
    (item: ServiceCard) => {
      router.push({
        pathname: '/service/[handle]/[slug]/[id]',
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

  const handleRefresh = useCallback(() => {
    void query.refetch();
  }, [query.refetch]);

  const handleEndReached = useCallback(() => {
    if (query.hasNextPage && !query.isFetchingNextPage) {
      void query.fetchNextPage();
    }
  }, [query.hasNextPage, query.isFetchingNextPage, query.fetchNextPage]);

  const renderItem = useCallback(
    ({ item }: { item: ServiceCard }) => (
      <View style={styles.cell}>
        <ServiceCardView
          item={item}
          priceLabel={formatPrice(item.price)}
          originalPriceLabel={item.originalPrice ? formatPrice(item.originalPrice) : null}
          viewabilityKey={item.id}
          onPressItem={handleOpenService}
          onPressArtistHandle={handleOpenArtist}
        />
      </View>
    ),
    [formatPrice, handleOpenArtist, handleOpenService],
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={['top']}>
      <View style={styles.topBar}>
        <Text style={[styles.heading, { color: palette.text }]}>Commission Services</Text>
        <Text style={[styles.subheading, { color: palette.textMuted }]}>
          {categorySlug
            ? COMMISSION_CATEGORIES.find((c) => c.slug === categorySlug)?.label ?? categorySlug
            : 'All categories'}
        </Text>
      </View>

      <View style={styles.filtersContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          <Pressable
            onPress={() => setCategorySlug(null)}
            style={[
              styles.chip,
              {
                backgroundColor: categorySlug === null ? palette.accent : palette.surface,
                borderColor: categorySlug === null ? palette.accent : palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                { color: categorySlug === null ? palette.accentText : palette.textSecondary },
              ]}
            >
              All
            </Text>
          </Pressable>
          {COMMISSION_CATEGORIES.map((cat) => {
            const active = categorySlug === cat.slug;
            return (
              <Pressable
                key={cat.slug}
                onPress={() => setCategorySlug(active ? null : cat.slug)}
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
                  {cat.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {(['trending', 'latest', 'random'] as const).map((s) => {
            const active = sort === s;
            return (
              <Pressable
                key={s}
                onPress={() => setSort(s)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? palette.primary : palette.surface,
                    borderColor: active ? palette.primary : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? palette.primaryText : palette.textSecondary },
                  ]}
                >
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </Text>
              </Pressable>
            );
          })}

          <Pressable
            onPress={() => setStatus(status === 'OPEN' ? null : 'OPEN')}
            style={[
              styles.chip,
              {
                backgroundColor: status === 'OPEN' ? palette.openBg : palette.surface,
                borderColor: status === 'OPEN' ? palette.openBg : palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                { color: status === 'OPEN' ? palette.openText : palette.textSecondary },
              ]}
            >
              OPEN
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setStatus(status === 'WAITLIST' ? null : 'WAITLIST')}
            style={[
              styles.chip,
              {
                backgroundColor: status === 'WAITLIST' ? palette.waitlistBg : palette.surface,
                borderColor: status === 'WAITLIST' ? palette.waitlistBg : palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                { color: status === 'WAITLIST' ? palette.waitlistText : palette.textSecondary },
              ]}
            >
              Waitlist
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setOnSale((v) => !v)}
            style={[
              styles.chip,
              {
                backgroundColor: onSale ? palette.saleBg : palette.surface,
                borderColor: onSale ? palette.saleBg : palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                { color: onSale ? palette.saleText : palette.textSecondary },
              ]}
            >
              On Sale
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setVerifiedOnly((v) => !v)}
            style={[
              styles.chip,
              {
                backgroundColor: verifiedOnly ? palette.verified : palette.surface,
                borderColor: verifiedOnly ? palette.verified : palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                { color: verifiedOnly ? '#0F172A' : palette.textSecondary },
              ]}
            >
              Verified
            </Text>
          </Pressable>
        </ScrollView>
      </View>

      {query.isError && services.length === 0 ? (
        <DriftFallbackBanner
          error={query.error}
          fallbackUrl={vgenUrls.commissions(categorySlug ?? undefined)}
          onRetry={handleRefresh}
        />
      ) : (
        <ListViewabilityProvider tracker={viewability.tracker}>
          <FlashList
            ref={listRef}
            data={services}
            numColumns={numColumns}
            keyExtractor={keyExtractor}
            drawDistance={500}
            viewabilityConfig={viewability.viewabilityConfig}
            onViewableItemsChanged={viewability.onViewableItemsChanged}
            contentContainerStyle={styles.listContent}
            onScroll={handleScroll}
            scrollEventThrottle={32}
            refreshControl={
              <RefreshControl
                refreshing={query.isRefetching}
                onRefresh={handleRefresh}
                tintColor={palette.accent}
              />
            }
            onEndReached={handleEndReached}
            onEndReachedThreshold={0.6}
            renderItem={renderItem}
            ListEmptyComponent={
              query.isLoading ? (
                <View style={styles.center}>
                  <ActivityIndicator color={palette.accent} />
                </View>
              ) : (
                <View style={styles.center}>
                  <Text style={{ color: palette.textMuted }}>
                    No services matched these filters.
                  </Text>
                </View>
              )
            }
            ListFooterComponent={
              query.isFetchingNextPage ? (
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  heading: {
    fontSize: 22,
    fontWeight: '900',
  },
  subheading: {
    fontSize: 12,
    marginTop: 2,
  },
  filtersContainer: {
    paddingBottom: SPACING.sm,
    gap: 6,
  },
  chipRow: {
    paddingHorizontal: SPACING.md,
    gap: 8,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: 2,
    paddingBottom: SPACING.xxl,
  },
  cell: { flex: 1, marginBottom: 5, paddingHorizontal: 2.5 },
  center: {
    paddingVertical: SPACING.xxl,
    alignItems: 'center',
  },
});
