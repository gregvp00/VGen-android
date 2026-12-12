import { vgenUrls, type ProductCard, type ServiceCard, type ShowcaseCard } from '@vgen/sdk';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ProductCardView, ServiceCardView, ShowcaseCardView } from '../src/components/Cards';
import { ArtistBadgeRow } from '../src/components/StatusPill';
import {
  useExchangeRates,
  useSearchAutocomplete,
  useSearchResults,
} from '../src/hooks/useVGenQueries';
import { ListViewabilityProvider, useListViewability } from '../src/media/viewability';
import { useMoneyFormatter } from '../src/sdk/VGenClientProvider';
import { usePreferences } from '../src/store/preferences';
import { RADIUS, SPACING } from '../src/theme/tokens';
import { useTheme } from '../src/theme/ThemeProvider';
import { openInVGenBrowser } from '../src/utils/openWeb';

type ResultTab = 'services' | 'products' | 'artists' | 'showcases';

export default function SearchScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const { recentSearches, addRecentSearch, clearRecentSearches } = usePreferences();

  const [inputText, setInputText] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [activeTab, setActiveTab] = useState<ResultTab>('services');

  const { data: rates } = useExchangeRates();
  const formatPrice = useMoneyFormatter(rates);
  const autoQuery = useSearchAutocomplete(inputText);
  const resultsQuery = useSearchResults(submittedQuery);

  const submitSearch = (text: string) => {
    const cleaned = text.trim();
    if (!cleaned) return;
    setInputText(cleaned);
    setSubmittedQuery(cleaned);
    addRecentSearch(cleaned);
  };

  const results = resultsQuery.data;

  const serviceViewability = useListViewability<ServiceCard>((item) => item.id);
  const productViewability = useListViewability<ProductCard>((item) => item.id);
  const showcaseViewability = useListViewability<ShowcaseCard>((item) => item.id);

  const handleOpenService = useCallback(
    (item: ServiceCard) => {
      router.push({
        pathname: '/service/[handle]/[slug]/[id]',
        params: { handle: item.artist.handle, slug: item.slug, id: item.id },
      });
    },
    [router],
  );

  const handleOpenProduct = useCallback(
    (item: ProductCard) => {
      router.push({
        pathname: '/product/[handle]/[slug]/[id]',
        params: { handle: item.seller.handle, slug: item.slug, id: item.id },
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

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      {/* Search Input */}
      <View style={styles.inputWrap}>
        <View
          style={[
            styles.inputBox,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Ionicons name="search" size={18} color={palette.textMuted} />
          <TextInput
            value={inputText}
            onChangeText={(val) => {
              setInputText(val);
              if (!val.trim()) setSubmittedQuery('');
            }}
            onSubmitEditing={() => submitSearch(inputText)}
            placeholder="Search services, tags, or @artists..."
            placeholderTextColor={palette.textMuted}
            returnKeyType="search"
            autoFocus
            style={[styles.input, { color: palette.text }]}
          />
          {inputText.length > 0 && (
            <Pressable
              onPress={() => {
                setInputText('');
                setSubmittedQuery('');
              }}
            >
              <Ionicons name="close-circle" size={18} color={palette.textMuted} />
            </Pressable>
          )}
        </View>
      </View>

      {/* Pre-submit: Autocomplete & Recent Searches */}
      {!submittedQuery ? (
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {autoQuery.data && autoQuery.data.users.length > 0 && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: palette.textMuted }]}>Artists</Text>
              {autoQuery.data.users.slice(0, 6).map((user) => (
                <Pressable
                  key={user.handle}
                  onPress={() =>
                    router.push({ pathname: '/artist/[handle]', params: { handle: user.handle } })
                  }
                  style={[
                    styles.artistRow,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  {user.avatarUrl ? (
                    <Image source={{ uri: user.avatarUrl }} style={styles.avatar} contentFit="cover" />
                  ) : (
                    <View style={[styles.avatar, { backgroundColor: palette.surfaceElevated }]} />
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.artistName, { color: palette.text }]}>
                      {user.displayName}
                    </Text>
                    <Text style={[styles.artistHandle, { color: palette.textMuted }]}>
                      @{user.handle}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={palette.textMuted} />
                </Pressable>
              ))}
            </View>
          )}

          {autoQuery.data && autoQuery.data.tags.length > 0 && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: palette.textMuted }]}>Suggested Tags</Text>
              <View style={styles.wrapRow}>
                {autoQuery.data.tags.slice(0, 12).map((tag) => (
                  <Pressable
                    key={tag.name}
                    onPress={() => submitSearch(tag.name)}
                    style={[
                      styles.chip,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: palette.text }]}>#{tag.name}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          {recentSearches.length > 0 && (
            <View style={styles.section}>
              <View style={styles.recentHeader}>
                <Text style={[styles.sectionTitle, { color: palette.textMuted }]}>
                  Recent Searches
                </Text>
                <Pressable onPress={clearRecentSearches}>
                  <Text style={[styles.clearText, { color: palette.accent }]}>Clear</Text>
                </Pressable>
              </View>
              <View style={styles.wrapRow}>
                {recentSearches.map((term) => (
                  <Pressable
                    key={term}
                    onPress={() => submitSearch(term)}
                    style={[
                      styles.chip,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                    ]}
                  >
                    <Ionicons name="time-outline" size={13} color={palette.textMuted} />
                    <Text style={[styles.chipText, { color: palette.text }]}>{term}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>
          {/* Result Tabs */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={styles.tabRow}
          >
            {(
              [
                { key: 'services', label: `Services (${results?.services.length ?? 0})` },
                { key: 'products', label: `Shop (${results?.products.length ?? 0})` },
                { key: 'artists', label: `Artists (${results?.artists.length ?? 0})` },
                { key: 'showcases', label: `Artworks (${results?.showcases.length ?? 0})` },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setActiveTab(tab.key)}
                  style={[
                    styles.tabPill,
                    {
                      backgroundColor: active ? palette.accent : palette.surface,
                      borderColor: active ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.tabPillText,
                      { color: active ? palette.accentText : palette.textSecondary },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {resultsQuery.isLoading ? (
            <View style={styles.center}>
              <ActivityIndicator color={palette.accent} />
            </View>
          ) : activeTab === 'services' ? (
            <ListViewabilityProvider tracker={serviceViewability.tracker}>
              <FlatList
                data={results?.services ?? []}
                numColumns={2}
                keyExtractor={(item) => item.id}
                viewabilityConfig={serviceViewability.viewabilityConfig}
                onViewableItemsChanged={serviceViewability.onViewableItemsChanged}
                contentContainerStyle={styles.servicesGridContent}
                columnWrapperStyle={styles.servicesColGap}
                renderItem={({ item }) => (
                  <View style={{ flex: 1 }}>
                    <ServiceCardView
                      item={item}
                      priceLabel={formatPrice(item.price)}
                      originalPriceLabel={item.originalPrice ? formatPrice(item.originalPrice) : null}
                      viewabilityKey={item.id}
                      onPressItem={handleOpenService}
                    />
                  </View>
                )}
                ListFooterComponent={
                  <Pressable
                    onPress={() => openInVGenBrowser(vgenUrls.canonicalSearch(submittedQuery))}
                    style={[styles.webBtn, { borderColor: palette.border }]}
                  >
                    <Ionicons name="open-outline" size={16} color={palette.accent} />
                    <Text style={[styles.webBtnText, { color: palette.accent }]}>
                      Open full search on VGen Web
                    </Text>
                  </Pressable>
                }
              />
            </ListViewabilityProvider>
          ) : activeTab === 'products' ? (
            <ListViewabilityProvider tracker={productViewability.tracker}>
              <FlatList
                data={results?.products ?? []}
                numColumns={2}
                keyExtractor={(item) => item.id}
                viewabilityConfig={productViewability.viewabilityConfig}
                onViewableItemsChanged={productViewability.onViewableItemsChanged}
                contentContainerStyle={styles.gridContent}
                columnWrapperStyle={styles.colGap}
                renderItem={({ item }) => (
                  <View style={{ flex: 1 }}>
                    <ProductCardView
                      item={item}
                      priceLabel={formatPrice(item.price)}
                      originalPriceLabel={item.originalPrice ? formatPrice(item.originalPrice) : null}
                      viewabilityKey={item.id}
                      onPressItem={handleOpenProduct}
                    />
                  </View>
                )}
              />
            </ListViewabilityProvider>
          ) : activeTab === 'artists' ? (
            <FlatList
              data={results?.artists ?? []}
              keyExtractor={(item) => item.handle}
              contentContainerStyle={styles.listContent}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() =>
                    router.push({ pathname: '/artist/[handle]', params: { handle: item.handle } })
                  }
                  style={[
                    styles.artistRow,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  {item.avatarUrl ? (
                    <Image
                      source={{ uri: item.avatarUrl }}
                      style={styles.avatar}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                    />
                  ) : (
                    <View style={[styles.avatar, { backgroundColor: palette.surfaceElevated }]} />
                  )}
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={[styles.artistName, { color: palette.text }]}>
                        {item.displayName}
                      </Text>
                      <ArtistBadgeRow artist={item} />
                    </View>
                    <Text style={[styles.artistHandle, { color: palette.textMuted }]}>
                      @{item.handle}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={palette.textMuted} />
                </Pressable>
              )}
            />
          ) : (
            <ListViewabilityProvider tracker={showcaseViewability.tracker}>
              <FlatList
                data={results?.showcases ?? []}
                numColumns={2}
                keyExtractor={(item) => item.id}
                viewabilityConfig={showcaseViewability.viewabilityConfig}
                onViewableItemsChanged={showcaseViewability.onViewableItemsChanged}
                contentContainerStyle={styles.gridContent}
                columnWrapperStyle={styles.colGap}
                renderItem={({ item }) => (
                  <View style={{ flex: 1 }}>
                    <ShowcaseCardView
                      item={item}
                      viewabilityKey={item.id}
                      onPressItem={handleOpenShowcase}
                    />
                  </View>
                )}
              />
            </ListViewabilityProvider>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  inputWrap: { padding: SPACING.md },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    height: 46,
  },
  input: { flex: 1, fontSize: 15 },
  scrollContent: { paddingHorizontal: SPACING.md, paddingBottom: SPACING.xxl, gap: SPACING.lg },
  section: { gap: SPACING.sm },
  sectionTitle: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5 },
  recentHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  clearText: { fontSize: 12, fontWeight: '700' },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  artistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  avatar: { width: 42, height: 42, borderRadius: RADIUS.pill },
  artistName: { fontSize: 14, fontWeight: '700' },
  artistHandle: { fontSize: 12 },
  tabRow: { paddingHorizontal: SPACING.md, gap: 8, paddingBottom: SPACING.sm },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  tabPillText: { fontSize: 12, fontWeight: '700' },
  gridContent: { paddingHorizontal: SPACING.md, gap: SPACING.md, paddingBottom: SPACING.xxl },
  servicesGridContent: { paddingHorizontal: 4, gap: 5, paddingBottom: SPACING.xxl },
  listContent: { paddingHorizontal: SPACING.md, gap: SPACING.sm, paddingBottom: SPACING.xxl },
  colGap: { gap: SPACING.sm },
  servicesColGap: { gap: 5 },
  center: { paddingVertical: SPACING.xxl, alignItems: 'center' },
  webBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    marginTop: SPACING.md,
  },
  webBtnText: { fontSize: 13, fontWeight: '700' },
});
