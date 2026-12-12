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
import { ArtistBadgeRow, AvailabilityPill, SalePill } from '../../../../src/components/StatusPill';
import { useExchangeRates, useServiceDetail } from '../../../../src/hooks/useVGenQueries';
import { useMoneyFormatter } from '../../../../src/sdk/VGenClientProvider';
import { usePreferences } from '../../../../src/store/preferences';
import { RADIUS, SPACING } from '../../../../src/theme/tokens';
import { useTheme } from '../../../../src/theme/ThemeProvider';
import { openInVGenBrowser } from '../../../../src/utils/openWeb';

const SCREEN_WIDTH = Dimensions.get('window').width;

export default function ServiceDetailScreen() {
  const params = useLocalSearchParams<{ handle: string; slug: string; id: string }>();
  const handle = params.handle ?? '';
  const slug = params.slug ?? '';
  const id = params.id ?? '';
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const { showMature } = usePreferences();
  const { isItemSaved, openSaveToList } = useVGenSavedLists();
  const [revealed, setRevealed] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const showScrollTopRef = useRef(false);

  const { data: rates } = useExchangeRates();
  const formatPrice = useMoneyFormatter(rates);
  const query = useServiceDetail(handle, slug, id);

  const service = query.data?.service;
  const reviews = query.data?.reviews ?? [];
  const canonicalUrl = vgenUrls.canonicalService(handle, slug, id);
  const saved = isItemSaved('service', id);

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <Stack.Screen
        options={{
          title: service?.title ?? 'Commission Service',
          headerRight: () => (
            <View style={styles.headerActions}>
              {service && (
                <Pressable
                  hitSlop={8}
                  onPress={() =>
                    openSaveToList({
                      kind: 'service',
                      itemId: service.id,
                      title: service.title,
                      imageUrl:
                        service.media[0]?.kind === 'video'
                          ? service.media[0].url
                          : (service.media[0]?.thumbnailUrl ?? service.media[0]?.url ?? null),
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
      ) : query.isError || !service ? (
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
            <MediaCarousel
              media={service.media}
              variableHeight
              shouldBlur={service.isMature && !showMature && !revealed}
              onRevealMature={() => setRevealed(true)}
            />

            <View style={styles.body}>
              <View style={styles.pillRow}>
                <AvailabilityPill status={service.availability} />
                {service.isOnSale && <SalePill discountPercent={service.discountPercent} />}
                {service.isInstantOrder && (
                  <View style={[styles.metaChip, { backgroundColor: palette.surfaceElevated }]}>
                    <Text style={[styles.metaChipText, { color: palette.accent }]}>
                      INSTANT ORDER
                    </Text>
                  </View>
                )}
              </View>

              <Text style={[styles.title, { color: palette.text }]}>{service.title}</Text>

              <View style={styles.priceRow}>
                <Text
                  style={[
                    styles.price,
                    { color: service.isOnSale && service.originalPrice ? palette.saleBg : palette.text },
                  ]}
                >
                  {formatPrice(service.price)}
                </Text>
                {service.originalPrice && (
                  <Text style={[styles.strikePrice, { color: palette.textMuted }]}>
                    {formatPrice(service.originalPrice)}
                  </Text>
                )}
                {service.slotsAvailable !== null && service.slotsAvailable !== undefined && (
                  <Text style={[styles.slots, { color: palette.accent }]}>
                    · {service.slotsAvailable} slots left
                  </Text>
                )}
              </View>

              {/* Artist Card */}
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/artist/[handle]',
                    params: { handle: service.artist.handle },
                  })
                }
                style={[
                  styles.artistCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                {service.artist.avatarUrl ? (
                  <Image
                    source={{ uri: service.artist.avatarUrl }}
                    style={styles.avatar}
                    contentFit="cover"
                  />
                ) : (
                  <View style={[styles.avatar, { backgroundColor: palette.surfaceElevated }]} />
                )}
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={[styles.artistName, { color: palette.text }]}>
                      {service.artist.displayName}
                    </Text>
                    <ArtistBadgeRow artist={service.artist} />
                  </View>
                  <Text style={[styles.artistHandle, { color: palette.textMuted }]}>
                    @{service.artist.handle}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
              </Pressable>

              {/* Non-clickable Licenses checklist with percentage/price increase */}
              <LicensesCard licenses={service.licenses} formatPrice={formatPrice} />

              {/* Description */}
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>About this service</Text>
                <Text style={[styles.descText, { color: palette.textSecondary }]}>
                  {service.description}
                </Text>
              </View>

              {/* Tiers / Options */}
              {service.tiers.length > 0 && (
                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: palette.text }]}>Options & Add-ons</Text>
                  {service.tiers.map((tier) => (
                    <View
                      key={tier.id}
                      style={[
                        styles.tierCard,
                        { backgroundColor: palette.surface, borderColor: palette.border },
                      ]}
                    >
                      <View style={styles.tierRow}>
                        <Text style={[styles.tierName, { color: palette.text }]}>{tier.name}</Text>
                        {tier.price && (
                          <Text style={[styles.tierPrice, { color: palette.accent }]}>
                            {formatPrice(tier.price)}
                          </Text>
                        )}
                      </View>
                      {tier.description && (
                        <Text style={[styles.tierDesc, { color: palette.textMuted }]}>
                          {tier.description}
                        </Text>
                      )}
                    </View>
                  ))}
                </View>
              )}

              {/* Terms & Policy: preview up to ~10 lines when collapsed */}
              {service.termsSummary && (
                <CollapsibleSection
                  title="Terms & Policy"
                  previewText={service.termsSummary}
                  collapsedLines={10}
                />
              )}

              {/* Verified Reviews: collapsed to max 3 with commissioned highlight images */}
              <ReviewsSection
                title="Verified Client Reviews"
                reviews={reviews}
                artistHandle={service.artist.handle}
                maxCollapsed={3}
              />
            </View>
          </ScrollView>

          <ScrollToTopButton
            visible={showScrollTop}
            bottomOffset={84 + Math.max(insets.bottom, 0)}
            onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
          />

          {/* Sticky CTA Bar -> Official VGen Web Handoff */}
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
                {service.isOnSale && service.originalPrice ? 'Sale Starting at' : 'Starting at'}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                <Text
                  style={[
                    styles.bottomPrice,
                    { color: service.isOnSale && service.originalPrice ? palette.saleBg : palette.text },
                  ]}
                >
                  {formatPrice(service.price)}
                </Text>
                {service.originalPrice && (
                  <Text style={[styles.strikePrice, { color: palette.textMuted }]}>
                    {formatPrice(service.originalPrice)}
                  </Text>
                )}
              </View>
            </View>
            <Pressable
              onPress={() => openInVGenBrowser(service.canonicalUrl)}
              style={[styles.ctaBtn, { backgroundColor: palette.accent }]}
            >
              <Text style={[styles.ctaText, { color: palette.accentText }]}>
                Request on VGen
              </Text>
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
  slide: { height: 270, position: 'relative' },
  slideImage: { width: '100%', height: '100%' },
  playOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  matureGate: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  matureText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  body: { padding: SPACING.lg, gap: SPACING.md },
  pillRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  metaChip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.sm },
  metaChipText: { fontSize: 10, fontWeight: '800' },
  title: { fontSize: 22, fontWeight: '900', lineHeight: 28 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  price: { fontSize: 22, fontWeight: '900' },
  strikePrice: { fontSize: 14, textDecorationLine: 'line-through' },
  slots: { fontSize: 13, fontWeight: '700' },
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
  section: { gap: SPACING.sm, marginTop: SPACING.xs },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  descText: { fontSize: 14, lineHeight: 21 },
  tierCard: {
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: 6,
  },
  tierRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tierName: { fontSize: 14, fontWeight: '700', flex: 1 },
  tierPrice: { fontSize: 14, fontWeight: '800' },
  tierDesc: { fontSize: 12, lineHeight: 18 },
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
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: RADIUS.pill,
  },
  ctaText: { fontSize: 14, fontWeight: '800' },
});
