import { vgenUrls } from '@vgen/sdk';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ProductCardView, ServiceCardView, ShowcaseCardView } from '../../src/components/Cards';
import { DriftFallbackBanner } from '../../src/components/DriftFallbackBanner';
import { ReviewsSection } from '../../src/components/ReviewsSection';
import { ScrollToTopButton } from '../../src/components/ScrollToTopButton';
import { ArtistBadgeRow, AvailabilityPill } from '../../src/components/StatusPill';
import { useArtistProfile, useExchangeRates } from '../../src/hooks/useVGenQueries';
import { useMoneyFormatter } from '../../src/sdk/VGenClientProvider';
import { usePreferences } from '../../src/store/preferences';
import { RADIUS, SPACING } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/ThemeProvider';
import { openInVGenBrowser } from '../../src/utils/openWeb';

type ArtistTab = 'services' | 'portfolio' | 'shop' | 'queue' | 'reviews' | 'terms';

export default function ArtistProfileScreen() {
  const { handle: rawHandle } = useLocalSearchParams<{ handle: string }>();
  const handle = typeof rawHandle === 'string' ? rawHandle : '';
  const router = useRouter();
  const { palette } = useTheme();
  const { isBookmarked, toggleBookmark } = usePreferences();
  const [tab, setTab] = useState<ArtistTab>('services');
  const [userSelectedTab, setUserSelectedTab] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const { data: rates } = useExchangeRates();
  const formatPrice = useMoneyFormatter(rates);
  const query = useArtistProfile(handle);
  const profile = query.data;
  const saved = isBookmarked('artist', handle);

  React.useEffect(() => {
    if (!profile || userSelectedTab) return;
    if (profile.services.length > 0) setTab('services');
    else if (profile.showcases.length > 0) setTab('portfolio');
    else if (profile.products.length > 0) setTab('shop');
  }, [profile, userSelectedTab]);

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <Stack.Screen
        options={{
          title: profile?.displayName ?? `@${handle}`,
          headerRight: () => (
            <View style={styles.headerActions}>
              {profile && (
                <Pressable
                  hitSlop={8}
                  onPress={() =>
                    toggleBookmark({
                      id: profile.handle,
                      kind: 'artist',
                      handle: profile.handle,
                      title: profile.displayName,
                      subtitle: `@${profile.handle}`,
                      imageUrl: profile.avatarUrl,
                      canonicalUrl: profile.canonicalUrl,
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
              <Pressable
                hitSlop={8}
                onPress={() => openInVGenBrowser(vgenUrls.canonicalArtist(handle))}
              >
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
      ) : query.isError || !profile ? (
        <DriftFallbackBanner
          error={query.error}
          fallbackUrl={vgenUrls.canonicalArtist(handle)}
          onRetry={() => query.refetch()}
        />
      ) : (
        <ScrollView
          ref={scrollRef}
          onScroll={(e) => {
            const y = e.nativeEvent.contentOffset.y;
            if (y > 420 && !showScrollTop) setShowScrollTop(true);
            else if (y < 260 && showScrollTop) setShowScrollTop(false);
          }}
          scrollEventThrottle={32}
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching}
              onRefresh={() => {
                void query.refetch();
              }}
              tintColor={palette.accent}
            />
          }
          contentContainerStyle={styles.content}
        >
          {/* Banner + Avatar */}
          <View style={styles.heroWrap}>
            {profile.bannerUrl ? (
              <Image source={{ uri: profile.bannerUrl }} style={styles.banner} contentFit="cover" />
            ) : (
              <View style={[styles.banner, { backgroundColor: palette.surfaceElevated }]} />
            )}

            <View style={styles.avatarRow}>
              {profile.avatarUrl ? (
                <Image
                  source={{ uri: profile.avatarUrl }}
                  style={[styles.avatar, { borderColor: palette.bg }]}
                  contentFit="cover"
                />
              ) : (
                <View
                  style={[
                    styles.avatar,
                    { backgroundColor: palette.surfaceElevated, borderColor: palette.bg },
                  ]}
                />
              )}
              <View style={styles.heroMeta}>
                <View style={styles.nameLine}>
                  <Text style={[styles.displayName, { color: palette.text }]}>
                    {profile.displayName}
                  </Text>
                  <ArtistBadgeRow artist={profile} />
                </View>
                <Text style={[styles.handle, { color: palette.textMuted }]}>@{profile.handle}</Text>
                <View style={styles.pillsRow}>
                  <AvailabilityPill status={profile.availability} />
                  {profile.rating && (
                    <View style={styles.ratingChip}>
                      <Ionicons name="star" size={13} color="#FBBF24" />
                      <Text style={[styles.ratingText, { color: palette.textSecondary }]}>
                        {profile.rating.average.toFixed(1)} ({profile.rating.count})
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            </View>

            {profile.bio.length > 0 && (
              <Text style={[styles.bio, { color: palette.textSecondary }]}>{profile.bio}</Text>
            )}

            {profile.socials.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.socialsRow}
              >
                {profile.socials.map((s, idx) => (
                  <Pressable
                    key={`${s.platform}-${s.url}-${idx}`}
                    onPress={() => openInVGenBrowser(s.url)}
                    style={[
                      styles.socialChip,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                    ]}
                  >
                    <Ionicons name="link-outline" size={13} color={palette.accent} />
                    <Text style={[styles.socialText, { color: palette.text }]}>{s.label}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>

          {/* Segmented Profile Tabs */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabsRow}
          >
            {(
              [
                { key: 'services', label: `Services (${profile.services.length})` },
                { key: 'portfolio', label: `Portfolio (${profile.showcases.length})` },
                { key: 'shop', label: `Shop (${profile.products.length})` },
                { key: 'queue', label: `Queue (${profile.queue.length})` },
                { key: 'reviews', label: `Reviews (${profile.reviews.length})` },
                { key: 'terms', label: 'Terms' },
              ] as const
            ).map((t) => {
              const active = tab === t.key;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => {
                    setUserSelectedTab(true);
                    setTab(t.key);
                  }}
                  style={[
                    styles.tabBtn,
                    {
                      backgroundColor: active ? palette.accent : palette.surface,
                      borderColor: active ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.tabText,
                      { color: active ? palette.accentText : palette.textSecondary },
                    ]}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Tab Panels */}
          <View style={styles.panel}>
            {tab === 'services' &&
              (profile.services.length > 0 ? (
                <View style={styles.stackGap}>
                  {profile.services.map((svc) => (
                    <ServiceCardView
                      key={svc.id}
                      item={svc}
                      priceLabel={formatPrice(svc.price)}
                      originalPriceLabel={svc.originalPrice ? formatPrice(svc.originalPrice) : null}
                      onPress={() =>
                        router.push({
                          pathname: '/service/[handle]/[slug]/[id]',
                          params: { handle: profile.handle, slug: svc.slug, id: svc.id },
                        })
                      }
                    />
                  ))}
                </View>
              ) : (
                <EmptyPanel
                  text="No commission services listed on this page."
                  url={profile.canonicalUrl}
                />
              ))}

            {tab === 'portfolio' &&
              (profile.showcases.length > 0 ? (
                <View style={styles.twoColGrid}>
                  {profile.showcases.map((sc) => (
                    <View key={sc.id} style={styles.halfCol}>
                      <ShowcaseCardView
                        item={sc}
                        onPress={() =>
                          router.push({
                            pathname: '/showcase/[handle]/[slug]/[id]',
                            params: { handle: profile.handle, slug: sc.slug, id: sc.id },
                          })
                        }
                      />
                    </View>
                  ))}
                </View>
              ) : (
                <EmptyPanel
                  text="No public portfolio showcases found."
                  url={`${profile.canonicalUrl}/portfolio`}
                />
              ))}

            {tab === 'shop' &&
              (profile.products.length > 0 ? (
                <View style={styles.stackGap}>
                  {profile.products.map((prod) => (
                    <ProductCardView
                      key={prod.id}
                      item={prod}
                      priceLabel={formatPrice(prod.price)}
                      originalPriceLabel={
                        prod.originalPrice ? formatPrice(prod.originalPrice) : null
                      }
                      onPress={() =>
                        router.push({
                          pathname: '/product/[handle]/[slug]/[id]',
                          params: { handle: profile.handle, slug: prod.slug, id: prod.id },
                        })
                      }
                    />
                  ))}
                </View>
              ) : (
                <EmptyPanel
                  text="No shop items loaded for this artist."
                  url={`${profile.canonicalUrl}/shop`}
                />
              ))}

            {tab === 'queue' &&
              (profile.queue.length > 0 ? (
                <View style={styles.stackGap}>
                  {profile.queue.map((q) => (
                    <View
                      key={q.id}
                      style={[
                        styles.infoCard,
                        { backgroundColor: palette.surface, borderColor: palette.border },
                      ]}
                    >
                      <Text style={[styles.infoTitle, { color: palette.text }]}>{q.title}</Text>
                      <Text style={[styles.infoSub, { color: palette.accent }]}>{q.status}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <EmptyPanel
                  text="Work queue is private or hosted on the web profile."
                  url={profile.canonicalUrl}
                />
              ))}

            {tab === 'reviews' &&
              (profile.reviews.length > 0 ? (
                <ReviewsSection
                  title="Verified Reviews"
                  reviews={profile.reviews}
                  artistHandle={profile.handle}
                  maxCollapsed={3}
                />
              ) : (
                <EmptyPanel
                  text="Open a specific service or view on VGen Web to inspect all verified reviews."
                  url={profile.canonicalUrl}
                />
              ))}

            {tab === 'terms' && (
              <View
                style={[
                  styles.infoCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.reviewBody, { color: palette.textSecondary }]}>
                  {profile.termsOfService ||
                    'Artist Terms of Service are shown on each commission service page on VGen.'}
                </Text>
              </View>
            )}
          </View>
        </ScrollView>
      )}
      <ScrollToTopButton
        visible={showScrollTop}
        onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
      />
    </View>
  );
}

function EmptyPanel({ text, url }: { text: string; url: string }) {
  const { palette } = useTheme();
  return (
    <View
      style={[
        styles.emptyCard,
        { backgroundColor: palette.surface, borderColor: palette.border },
      ]}
    >
      <Text style={[styles.emptyText, { color: palette.textMuted }]}>{text}</Text>
      <Pressable
        onPress={() => openInVGenBrowser(url)}
        style={[styles.openWebBtn, { backgroundColor: palette.surfaceElevated }]}
      >
        <Ionicons name="open-outline" size={15} color={palette.accent} />
        <Text style={[styles.openWebText, { color: palette.accent }]}>View on VGen Web</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { paddingBottom: SPACING.xxl },
  heroWrap: { paddingBottom: SPACING.md },
  banner: { width: '100%', height: 140 },
  avatarRow: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.lg,
    marginTop: -28,
    gap: SPACING.md,
    alignItems: 'flex-end',
  },
  avatar: {
    width: 82,
    height: 82,
    borderRadius: RADIUS.pill,
    borderWidth: 4,
  },
  heroMeta: { flex: 1, paddingTop: 32, gap: 3 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  displayName: { fontSize: 20, fontWeight: '900' },
  handle: { fontSize: 13 },
  pillsRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  ratingChip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingText: { fontSize: 12, fontWeight: '700' },
  bio: {
    paddingHorizontal: SPACING.lg,
    marginTop: SPACING.md,
    fontSize: 13,
    lineHeight: 20,
  },
  socialsRow: { paddingHorizontal: SPACING.lg, marginTop: SPACING.md, gap: 8 },
  socialChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  socialText: { fontSize: 12, fontWeight: '600' },
  tabsRow: { paddingHorizontal: SPACING.lg, gap: 8, paddingVertical: SPACING.sm },
  tabBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  tabText: { fontSize: 12, fontWeight: '700' },
  panel: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.sm },
  stackGap: { gap: SPACING.md },
  twoColGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  halfCol: { width: '50%', paddingHorizontal: 5 },
  infoCard: {
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: 6,
  },
  infoTitle: { fontSize: 14, fontWeight: '700' },
  infoSub: { fontSize: 12, fontWeight: '700' },
  reviewHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  reviewBody: { fontSize: 13, lineHeight: 19 },
  emptyCard: {
    padding: SPACING.xl,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    alignItems: 'center',
    gap: SPACING.md,
  },
  emptyText: { fontSize: 13, textAlign: 'center' },
  openWebBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
  },
  openWebText: { fontSize: 12, fontWeight: '700' },
});
