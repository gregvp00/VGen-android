import { vgenUrls } from '@vgen/sdk';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CollapsibleSection } from '../../../../src/components/CollapsibleSection';
import { DriftFallbackBanner } from '../../../../src/components/DriftFallbackBanner';
import { LicensesCard } from '../../../../src/components/LicensesCard';
import { MediaCarousel } from '../../../../src/components/MediaCarousel';
import { ReviewsSection } from '../../../../src/components/ReviewsSection';
import { useVGenSavedLists } from '../../../../src/components/SavedListPickerProvider';
import { ScrollToTopButton } from '../../../../src/components/ScrollToTopButton';
import { ArtistBadgeRow, SalePill } from '../../../../src/components/StatusPill';
import { useExchangeRates, useProductDetail } from '../../../../src/hooks/useVGenQueries';
import { useMoneyFormatter } from '../../../../src/sdk/VGenClientProvider';
import { RADIUS, SPACING } from '../../../../src/theme/tokens';
import { useTheme } from '../../../../src/theme/ThemeProvider';
import { openInVGenBrowser } from '../../../../src/utils/openWeb';

const SCREEN_WIDTH = Dimensions.get('window').width;

export default function ProductDetailScreen() {
  const params = useLocalSearchParams<{ handle: string; slug: string; id: string }>();
  const handle = params.handle ?? '';
  const slug = params.slug ?? '';
  const id = params.id ?? '';
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const { isItemSaved, openSaveToList } = useVGenSavedLists();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const showScrollTopRef = useRef(false);

  const { data: rates } = useExchangeRates();
  const formatPrice = useMoneyFormatter(rates);
  const query = useProductDetail(handle, slug, id);

  const product = query.data?.product;
  const reviews = query.data?.reviews ?? [];
  const canonicalUrl = vgenUrls.canonicalProduct(handle, slug, id);
  const saved = isItemSaved('product', id);

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <Stack.Screen
        options={{
          title: product?.title ?? 'Shop Product',
          headerRight: () => (
            <View style={styles.headerActions}>
              {product && (
                <Pressable
                  hitSlop={8}
                  onPress={() =>
                    openSaveToList({
                      kind: 'product',
                      itemId: product.id,
                      title: product.title,
                      imageUrl:
                        product.media[0]?.kind === 'video'
                          ? product.media[0].url
                          : (product.media[0]?.thumbnailUrl ?? product.media[0]?.url ?? null),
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
      ) : query.isError || !product ? (
        <DriftFallbackBanner
          error={query.error}
          fallbackUrl={canonicalUrl}
          onRetry={() => query.refetch()}
        />
      ) : (
        <>
          <ScrollView
            ref={scrollRef}
            onScroll={(e) => {
              const y = e.nativeEvent.contentOffset.y;
              if (y > 420 && !showScrollTopRef.current) {
                showScrollTopRef.current = true;
                setShowScrollTop(true);
              } else if (y < 260 && showScrollTopRef.current) {
                showScrollTopRef.current = false;
                setShowScrollTop(false);
              }
            }}
            scrollEventThrottle={32}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Full-width variable-height swipeable Media Gallery */}
            <MediaCarousel media={product.media} variableHeight />

            <View style={styles.body}>
              {product.isOnSale && <SalePill discountPercent={product.discountPercent} />}
              <Text style={[styles.title, { color: palette.text }]}>{product.title}</Text>

              <View style={styles.priceRow}>
                <Text
                  style={[
                    styles.price,
                    { color: product.isOnSale && product.originalPrice ? palette.saleBg : palette.text },
                  ]}
                >
                  {formatPrice(product.price)}
                </Text>
                {product.originalPrice && (
                  <Text style={[styles.strikePrice, { color: palette.textMuted }]}>
                    {formatPrice(product.originalPrice)}
                  </Text>
                )}
                {product.rating && (
                  <View style={styles.ratingInline}>
                    <Ionicons name="star" size={14} color="#FBBF24" />
                    <Text style={[styles.ratingText, { color: palette.textSecondary }]}>
                      {product.rating.average.toFixed(1)} ({product.rating.count})
                    </Text>
                  </View>
                )}
                {product.soldCount > 0 && (
                  <Text style={[styles.soldText, { color: palette.textMuted }]}>
                    · {product.soldCount} sold
                  </Text>
                )}
              </View>

              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/artist/[handle]',
                    params: { handle: product.seller.handle },
                  })
                }
                style={[
                  styles.sellerCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                {product.seller.avatarUrl ? (
                  <Image
                    source={{ uri: product.seller.avatarUrl }}
                    style={styles.avatar}
                    contentFit="cover"
                  />
                ) : (
                  <View style={[styles.avatar, { backgroundColor: palette.surfaceElevated }]} />
                )}
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={[styles.sellerName, { color: palette.text }]}>
                      {product.seller.displayName}
                    </Text>
                    <ArtistBadgeRow artist={product.seller} />
                  </View>
                  <Text style={[styles.sellerHandle, { color: palette.textMuted }]}>
                    @{product.seller.handle}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
              </Pressable>

              {/* Non-clickable Licenses checklist with percentage/price increase */}
              <LicensesCard licenses={product.licenses} formatPrice={formatPrice} />

              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>Product Details</Text>
                <Text style={[styles.descText, { color: palette.textSecondary }]}>
                  {product.description}
                </Text>
              </View>

              {product.fileHighlights.length > 0 && (
                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: palette.text }]}>Included Files</Text>
                  {product.fileHighlights.map((line, idx) => (
                    <Text key={idx} style={[styles.descText, { color: palette.textSecondary }]}>
                      • {line}
                    </Text>
                  ))}
                </View>
              )}

              {/* Terms & Policy: preview up to ~10 lines when collapsed */}
              {(product.termsSummary || product.licenseSummary) && (
                <CollapsibleSection
                  title="Terms & Policy"
                  previewText={[product.licenseSummary, product.termsSummary]
                    .filter(Boolean)
                    .join('\n\n')}
                  collapsedLines={10}
                />
              )}

              {/* Buyer Reviews: collapsed to max 3 */}
              <ReviewsSection
                title="Buyer Reviews"
                reviews={reviews}
                artistHandle={product.seller.handle}
                maxCollapsed={3}
              />
            </View>
          </ScrollView>

          <ScrollToTopButton
            visible={showScrollTop}
            bottomOffset={84 + Math.max(insets.bottom, 0)}
            onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
          />

          <View
            style={[
              styles.bottomBar,
              {
                backgroundColor: palette.tabBarBg,
                borderTopColor: palette.border,
                paddingBottom: Math.max(insets.bottom, SPACING.md),
              },
            ]}
          >
            <View>
              <Text style={[styles.bottomLabel, { color: palette.textMuted }]}>
                {product.isOnSale && product.originalPrice ? 'Sale Price' : 'Price'}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                <Text
                  style={[
                    styles.bottomPrice,
                    { color: product.isOnSale && product.originalPrice ? palette.saleBg : palette.text },
                  ]}
                >
                  {formatPrice(product.price)}
                </Text>
                {product.originalPrice && (
                  <Text style={[styles.strikePrice, { color: palette.textMuted }]}>
                    {formatPrice(product.originalPrice)}
                  </Text>
                )}
              </View>
            </View>
            <Pressable
              onPress={() => openInVGenBrowser(product.canonicalUrl)}
              style={[styles.ctaBtn, { backgroundColor: palette.accent }]}
            >
              <Text style={[styles.ctaText, { color: palette.accentText }]}>Buy on VGen</Text>
              <Ionicons name="open-outline" size={16} color={palette.accentText} />
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scrollContent: { paddingBottom: 100 },
  slide: { height: 280 },
  slideImage: { width: '100%', height: '100%' },
  body: { padding: SPACING.lg, gap: SPACING.md },
  title: { fontSize: 22, fontWeight: '900', lineHeight: 28 },
  priceRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  price: { fontSize: 22, fontWeight: '900' },
  strikePrice: { fontSize: 14, textDecorationLine: 'line-through' },
  ratingInline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingText: { fontSize: 13, fontWeight: '700' },
  soldText: { fontSize: 13 },
  sellerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  avatar: { width: 44, height: 44, borderRadius: RADIUS.pill },
  sellerName: { fontSize: 15, fontWeight: '700' },
  sellerHandle: { fontSize: 12 },
  section: { gap: SPACING.sm, marginTop: SPACING.xs },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  descText: { fontSize: 14, lineHeight: 21 },
  reviewCard: {
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: 6,
  },
  reviewRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderTopWidth: 1,
  },
  bottomLabel: { fontSize: 11 },
  bottomPrice: { fontSize: 18, fontWeight: '900' },
  ctaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: RADIUS.pill,
  },
  ctaText: { fontSize: 14, fontWeight: '800' },
});
