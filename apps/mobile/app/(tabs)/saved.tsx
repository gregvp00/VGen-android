import {
  isVideoMediaUrl,
  type ProductCard,
  type ServiceCard,
  type VGenListVisibility,
  type VGenSavedListSummary,
} from '@vgen/sdk';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  Platform,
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
import { AutoplayVideo } from '../../src/components/AutoplayVideo';
import { useVGenSavedLists } from '../../src/components/SavedListPickerProvider';
import { ScrollToTopButton } from '../../src/components/ScrollToTopButton';
import { ServiceThumbnail } from '../../src/components/ServiceThumbnail';
import { AvailabilityPill, SalePill } from '../../src/components/StatusPill';
import {
  useExchangeRates,
  useSavedListItems,
  useSavedLists,
} from '../../src/hooks/useVGenQueries';
import { ListViewabilityProvider, useListViewability } from '../../src/media/viewability';
import { useAuth, useMoneyFormatter } from '../../src/sdk/VGenClientProvider';
import { RADIUS, SPACING } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/ThemeProvider';
import { openInVGenBrowser } from '../../src/utils/openWeb';

type VisibilityFilter = 'ALL' | VGenListVisibility;
type ItemKindFilter = 'ALL' | 'service' | 'product';

type ListEntry =
  | { readonly kind: 'service'; readonly id: string; readonly item: ServiceCard }
  | { readonly kind: 'product'; readonly id: string; readonly item: ProductCard };

const listCardKeyExtractor = (item: VGenSavedListSummary) => item.id;
const entryKeyExtractor = (entry: ListEntry) => `${entry.kind}:${entry.id}`;

const SavedListOverviewCard = React.memo(function SavedListOverviewCard({
  list,
  onOpen,
  onEdit,
  onDelete,
}: {
  readonly list: VGenSavedListSummary;
  readonly onOpen: (list: VGenSavedListSummary) => void;
  readonly onEdit: (list: VGenSavedListSummary) => void;
  readonly onDelete: (list: VGenSavedListSummary) => void;
}) {
  const { palette } = useTheme();
  const isPrivate = list.visibility === 'PRIVATE';
  const previews = list.previewMedia.slice(0, 3);

  return (
    <Pressable
      onPress={() => onOpen(list)}
      style={({ pressed }) => [
        styles.listCard,
        {
          backgroundColor: palette.surface,
          borderColor: palette.border,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      {/* 3-slot media collage preview (matching VGen web saved list cards) */}
      <View style={[styles.collageRow, { backgroundColor: palette.surfaceElevated }]}>
        {[0, 1, 2].map((slotIdx) => {
          const media = previews[slotIdx];
          const isVideo = Boolean(media && (media.kind === 'video' || isVideoMediaUrl(media.url)));
          return (
            <View
              key={slotIdx}
              style={[
                styles.collageSlot,
                slotIdx > 0 && { borderLeftWidth: 1, borderLeftColor: palette.bg },
                { backgroundColor: media?.dominantColor ?? palette.surfaceElevated },
              ]}
            >
              {media ? (
                isVideo ? (
                  <AutoplayVideo
                    uri={media.url}
                    posterUrl={media.thumbnailUrl}
                    dominantColor={media.dominantColor}
                    contentFit="cover"
                    viewabilityKey={list.id}
                  />
                ) : (
                  <Image
                    source={{ uri: media.thumbnailUrl ?? media.url }}
                    style={styles.fillImg}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    allowDownscaling
                    autoplay
                    transition={120}
                  />
                )
              ) : (
                <View style={styles.collageEmpty}>
                  {slotIdx === 1 && previews.length === 0 && (
                    <Ionicons name="bookmark-outline" size={24} color={palette.textMuted} />
                  )}
                </View>
              )}
            </View>
          );
        })}

        <View
          style={[
            styles.visBadgeOverlay,
            {
              backgroundColor: isPrivate ? 'rgba(15, 16, 26, 0.84)' : palette.accent,
            },
          ]}
        >
          <Ionicons
            name={isPrivate ? 'lock-closed' : 'globe-outline'}
            size={11}
            color={isPrivate ? '#E2E8F0' : palette.accentText}
          />
          <Text
            style={[
              styles.visBadgeText,
              { color: isPrivate ? '#E2E8F0' : palette.accentText },
            ]}
          >
            {isPrivate ? 'PRIVATE' : 'PUBLIC'}
          </Text>
        </View>
      </View>

      <View style={styles.listCardBody}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text numberOfLines={1} style={[styles.listCardTitle, { color: palette.text }]}>
            {list.name}
          </Text>
          <Text style={[styles.listCardSub, { color: palette.textMuted }]}>
            {list.itemCount} {list.itemCount === 1 ? 'item' : 'items'}
            {typeof list.artistsCount === 'number' && list.artistsCount > 0
              ? ` · ${list.artistsCount} ${list.artistsCount === 1 ? 'creator' : 'creators'}`
              : ''}
          </Text>
        </View>

        <View style={styles.listCardActions}>
          <Pressable
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${list.name}`}
            onPress={() => onEdit(list)}
            style={[styles.iconCircleBtn, { backgroundColor: palette.surfaceElevated }]}
          >
            <Ionicons name="create-outline" size={16} color={palette.textSecondary} />
          </Pressable>
          <Pressable
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${list.name}`}
            onPress={() => onDelete(list)}
            style={[styles.iconCircleBtn, { backgroundColor: palette.surfaceElevated }]}
          >
            <Ionicons name="trash-outline" size={16} color={palette.textMuted} />
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
});

const SavedListEntryCard = React.memo(function SavedListEntryCard({
  entry,
  priceLabel,
  originalPriceLabel,
  onOpen,
  onRemove,
}: {
  readonly entry: ListEntry;
  readonly priceLabel: string;
  readonly originalPriceLabel: string | null;
  readonly onOpen: (entry: ListEntry) => void;
  readonly onRemove: (entry: ListEntry) => void;
}) {
  const { palette } = useTheme();
  const entryKey = entryKeyExtractor(entry);

  if (entry.kind === 'product') {
    const prod = entry.item;
    const media = prod.media[0];
    const isVideo = Boolean(media && (media.kind === 'video' || isVideoMediaUrl(media.url)));
    const uri = isVideo ? (media?.url ?? null) : (media?.thumbnailUrl ?? media?.url ?? null);

    return (
      <Pressable
        onPress={() => onOpen(entry)}
        style={({ pressed }) => [
          styles.compactCard,
          {
            backgroundColor: palette.surface,
            borderColor: palette.border,
            opacity: pressed ? 0.92 : 1,
          },
        ]}
      >
        <View style={[styles.compactMediaWrap, { backgroundColor: palette.surfaceElevated }]}>
          {uri ? (
            isVideo ? (
              <AutoplayVideo
                uri={uri}
                posterUrl={media?.thumbnailUrl}
                dominantColor={media?.dominantColor}
                contentFit="cover"
                viewabilityKey={entryKey}
              />
            ) : (
              <Image
                source={{ uri }}
                style={styles.fillImg}
                contentFit="cover"
                cachePolicy="memory-disk"
                allowDownscaling
                autoplay
                transition={120}
              />
            )
          ) : (
            <View style={styles.mediaPlaceholder}>
              <Ionicons name="bag-handle-outline" size={26} color={palette.textMuted} />
            </View>
          )}
        </View>

        <View style={styles.compactBody}>
          <View style={styles.compactTopRow}>
            <View style={styles.pillCluster}>
              <View style={[styles.inlineKindPill, { backgroundColor: palette.primary }]}>
                <Text style={[styles.kindPillText, { color: palette.primaryText }]}>SHOP</Text>
              </View>
              {prod.isOnSale && <SalePill discountPercent={prod.discountPercent} />}
            </View>
            <Pressable
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${prod.title} from list`}
              onPress={() => onRemove(entry)}
              style={[styles.compactTrashBtn, { backgroundColor: palette.surfaceElevated }]}
            >
              <Ionicons name="trash-outline" size={15} color={palette.textMuted} />
            </Pressable>
          </View>

          <Text numberOfLines={2} style={[styles.compactTitle, { color: palette.text }]}>
            {prod.title}
          </Text>
          <View style={styles.compactFooter}>
            <Text numberOfLines={1} style={[styles.cardSubtitle, { color: palette.textSecondary }]}>
              {prod.seller.displayName}
            </Text>
            <View style={styles.pricePair}>
              <Text
                style={[
                  styles.priceText,
                  { color: prod.isOnSale && originalPriceLabel ? palette.saleBg : palette.text },
                ]}
              >
                {priceLabel}
              </Text>
              {originalPriceLabel && (
                <Text style={[styles.strikeText, { color: palette.textMuted }]}>
                  {originalPriceLabel}
                </Text>
              )}
            </View>
          </View>
        </View>
      </Pressable>
    );
  }

  // Full-width 16:9 Service card with principal-color grain backdrop & WebM autoplay
  const svc = entry.item;
  const media = svc.media[0];
  const isVideo = Boolean(media && (media.kind === 'video' || isVideoMediaUrl(media.url)));
  const uri = isVideo ? (media?.url ?? null) : (media?.thumbnailUrl ?? media?.url ?? null);

  return (
    <Pressable
      onPress={() => onOpen(entry)}
      style={({ pressed }) => [
        styles.serviceCard,
        {
          backgroundColor: palette.surface,
          borderColor: palette.border,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      <View style={[styles.serviceMediaWrap, { backgroundColor: palette.surfaceElevated }]}>
        {uri ? (
          <ServiceThumbnail
            uri={uri}
            isVideo={isVideo}
            posterUrl={media?.thumbnailUrl}
            dominantColor={media?.dominantColor}
            width={media?.width}
            height={media?.height}
            recyclingKey={`saved-svc-${svc.id}`}
            viewabilityKey={entryKey}
            autoplay
          />
        ) : (
          <View style={styles.mediaPlaceholder}>
            <Ionicons name="brush-outline" size={32} color={palette.textMuted} />
          </View>
        )}

        <View style={styles.topLeftOverlay}>
          <AvailabilityPill status={svc.availability} />
        </View>

        {svc.isOnSale && (
          <View style={styles.bottomRightOverlay}>
            <SalePill discountPercent={svc.discountPercent} />
          </View>
        )}
      </View>

      <View style={styles.serviceBody}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text numberOfLines={2} style={[styles.serviceTitle, { color: palette.text }]}>
            {svc.title}
          </Text>
          <View style={styles.serviceMetaRow}>
            <Text numberOfLines={1} style={[styles.cardSubtitle, { color: palette.textSecondary }]}>
              {svc.artist.displayName}
            </Text>
            <View style={styles.pricePair}>
              <Text
                style={[
                  styles.priceText,
                  { color: svc.isOnSale && originalPriceLabel ? palette.saleBg : palette.text },
                ]}
              >
                {priceLabel}
              </Text>
              {originalPriceLabel && (
                <Text style={[styles.strikeText, { color: palette.textMuted }]}>
                  {originalPriceLabel}
                </Text>
              )}
            </View>
          </View>
        </View>

        <Pressable
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${svc.title} from list`}
          onPress={() => onRemove(entry)}
          style={[styles.trashBtn, { backgroundColor: palette.surfaceElevated }]}
        >
          <Ionicons name="trash-outline" size={16} color={palette.textMuted} />
        </Pressable>
      </View>
    </Pressable>
  );
});

export default function SavedScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const { isSignedIn, user } = useAuth();
  const { openCreateList, openEditList, removeItemFromList, confirmDeleteList } =
    useVGenSavedLists();

  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>('ALL');
  const [selectedListId, setSelectedListId] = useState<string | null>(null);
  const [itemFilter, setItemFilter] = useState<ItemKindFilter>('ALL');
  const [showScrollTop, setShowScrollTop] = useState(false);
  const showScrollTopRef = useRef(false);
  const listsRef = useRef<FlatList<VGenSavedListSummary>>(null);
  const itemsRef = useRef<FlatList<ListEntry>>(null);

  const { data: rates } = useExchangeRates();
  const formatPrice = useMoneyFormatter(rates);

  const listsQuery = useSavedLists();
  const refetchListsRef = useRef(listsQuery.refetch);
  refetchListsRef.current = listsQuery.refetch;

  const allLists = listsQuery.data ?? [];
  const selectedList = useMemo(
    () => (selectedListId ? allLists.find((l) => l.id === selectedListId) ?? null : null),
    [allLists, selectedListId],
  );

  const listItemsQuery = useSavedListItems(selectedList?.id ?? null);
  const refetchItemsRef = useRef(listItemsQuery.refetch);
  refetchItemsRef.current = listItemsQuery.refetch;

  useFocusEffect(
    useCallback(() => {
      if (isSignedIn) {
        void refetchListsRef.current();
        if (selectedListId) {
          void refetchItemsRef.current();
        }
      }
    }, [isSignedIn, selectedListId]),
  );

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (selectedListId !== null) {
          setSelectedListId(null);
          setShowScrollTop(false);
          showScrollTopRef.current = false;
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, [selectedListId]),
  );

  const filteredLists = useMemo(() => {
    if (visibilityFilter === 'ALL') return allLists;
    return allLists.filter((l) => l.visibility === visibilityFilter);
  }, [allLists, visibilityFilter]);

  const publicCount = useMemo(
    () => allLists.filter((l) => l.visibility === 'PUBLIC').length,
    [allLists],
  );
  const privateCount = useMemo(
    () => allLists.filter((l) => l.visibility === 'PRIVATE').length,
    [allLists],
  );

  const listEntries = useMemo<ListEntry[]>(() => {
    const svcs = (listItemsQuery.data?.services ?? []).map(
      (item): ListEntry => ({ kind: 'service', id: item.id, item }),
    );
    const prods = (listItemsQuery.data?.products ?? []).map(
      (item): ListEntry => ({ kind: 'product', id: item.id, item }),
    );
    if (itemFilter === 'service') return svcs;
    if (itemFilter === 'product') return prods;
    return [...svcs, ...prods];
  }, [itemFilter, listItemsQuery.data]);

  const listsViewability = useListViewability<VGenSavedListSummary>(listCardKeyExtractor);
  const entriesViewability = useListViewability<ListEntry>(entryKeyExtractor);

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

  const handleOpenList = useCallback((list: VGenSavedListSummary) => {
    setItemFilter('ALL');
    setShowScrollTop(false);
    showScrollTopRef.current = false;
    setSelectedListId(list.id);
  }, []);

  const handleCloseList = useCallback(() => {
    setSelectedListId(null);
    setShowScrollTop(false);
    showScrollTopRef.current = false;
  }, []);

  const handleDeleteList = useCallback(
    (list: VGenSavedListSummary) => {
      confirmDeleteList(list, () => {
        if (selectedListId === list.id) {
          setSelectedListId(null);
        }
      });
    },
    [confirmDeleteList, selectedListId],
  );

  const handleOpenEntry = useCallback(
    (entry: ListEntry) => {
      if (entry.kind === 'service') {
        router.push({
          pathname: '/service/[handle]/[slug]/[id]',
          params: {
            handle: entry.item.artist.handle,
            slug: entry.item.slug,
            id: entry.item.id,
          },
        });
      } else {
        router.push({
          pathname: '/product/[handle]/[slug]/[id]',
          params: {
            handle: entry.item.seller.handle,
            slug: entry.item.slug,
            id: entry.item.id,
          },
        });
      }
    },
    [router],
  );

  const handleRemoveEntry = useCallback(
    (entry: ListEntry) => {
      if (!selectedList) return;
      void removeItemFromList({
        listId: selectedList.id,
        kind: entry.kind,
        itemId: entry.id,
      });
    },
    [removeItemFromList, selectedList],
  );

  const renderOverviewCard = useCallback(
    ({ item }: { item: VGenSavedListSummary }) => (
      <SavedListOverviewCard
        list={item}
        onOpen={handleOpenList}
        onEdit={openEditList}
        onDelete={handleDeleteList}
      />
    ),
    [handleDeleteList, handleOpenList, openEditList],
  );

  const renderEntryCard = useCallback(
    ({ item }: { item: ListEntry }) => (
      <SavedListEntryCard
        entry={item}
        priceLabel={formatPrice(item.item.price)}
        originalPriceLabel={item.item.originalPrice ? formatPrice(item.item.originalPrice) : null}
        onOpen={handleOpenEntry}
        onRemove={handleRemoveEntry}
      />
    ),
    [formatPrice, handleOpenEntry, handleRemoveEntry],
  );

  if (!isSignedIn) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={['top']}>
        <View style={styles.header}>
          <Text style={[styles.heading, { color: palette.text }]}>Saved Lists</Text>
          <Text style={[styles.subheading, { color: palette.textMuted }]}>
            Synced VGen public &amp; private bookmark lists
          </Text>
        </View>
        <View style={styles.gate}>
          <View
            style={[
              styles.gateIcon,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Ionicons name="bookmarks-outline" size={32} color={palette.accent} />
          </View>
          <Text style={[styles.emptyTitle, { color: palette.text }]}>
            Sign in to view your VGen lists
          </Text>
          <Text style={[styles.emptySub, { color: palette.textMuted }]}>
            VGen bookmarks always live inside a public or private list. Sign in to view, organize,
            and sync your lists with vgen.co.
          </Text>
          <Pressable
            onPress={() => router.push('/auth/login' as Href)}
            style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
          >
            <Ionicons name="log-in-outline" size={18} color={palette.accentText} />
            <Text style={[styles.primaryBtnText, { color: palette.accentText }]}>
              Sign in to VGen
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // Detail View: Items inside a specific VGen Saved List
  if (selectedList) {
    const isPrivate = selectedList.visibility === 'PRIVATE';
    const serviceCount = listItemsQuery.data?.services.length ?? 0;
    const productCount = listItemsQuery.data?.products.length ?? 0;
    const totalLoaded = serviceCount + productCount;

    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={['top']}>
        <View style={styles.detailHeader}>
          <Pressable
            onPress={handleCloseList}
            hitSlop={10}
            style={[styles.backBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <Ionicons name="arrow-back" size={19} color={palette.text} />
          </Pressable>

          <View style={{ flex: 1 }}>
            <View style={styles.detailTitleRow}>
              <Text numberOfLines={1} style={[styles.detailHeading, { color: palette.text }]}>
                {selectedList.name}
              </Text>
            </View>
            <View style={styles.detailSubRow}>
              <Ionicons
                name={isPrivate ? 'lock-closed-outline' : 'globe-outline'}
                size={12}
                color={isPrivate ? palette.textMuted : palette.accent}
              />
              <Text style={[styles.subheading, { color: palette.textMuted, marginTop: 0 }]}>
                {isPrivate ? 'Private list' : 'Public list'} · {totalLoaded || selectedList.itemCount}{' '}
                {(totalLoaded || selectedList.itemCount) === 1 ? 'item' : 'items'}
              </Text>
            </View>
          </View>

          <Pressable
            hitSlop={8}
            onPress={() => openEditList(selectedList)}
            style={[styles.headerIconBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <Ionicons name="create-outline" size={18} color={palette.text} />
          </Pressable>
          <Pressable
            hitSlop={8}
            onPress={() => openInVGenBrowser(selectedList.canonicalUrl)}
            style={[styles.headerIconBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <Ionicons name="open-outline" size={18} color={palette.text} />
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterWrap}
          contentContainerStyle={styles.filterRow}
        >
          {(
            [
              { key: 'ALL', label: `All (${totalLoaded})` },
              { key: 'service', label: `Services (${serviceCount})` },
              { key: 'product', label: `Shop (${productCount})` },
            ] as const
          ).map((tab) => {
            const active = itemFilter === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setItemFilter(tab.key)}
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
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <ListViewabilityProvider tracker={entriesViewability.tracker}>
          <FlatList
            ref={itemsRef}
            data={listEntries}
            keyExtractor={entryKeyExtractor}
            viewabilityConfig={entriesViewability.viewabilityConfig}
            onViewableItemsChanged={entriesViewability.onViewableItemsChanged}
            contentContainerStyle={styles.listContent}
            onScroll={handleScroll}
            scrollEventThrottle={32}
            refreshControl={
              <RefreshControl
                refreshing={listItemsQuery.isRefetching}
                onRefresh={() => {
                  void listItemsQuery.refetch();
                  void listsQuery.refetch();
                }}
                tintColor={palette.accent}
              />
            }
            renderItem={renderEntryCard}
            ListEmptyComponent={
              listItemsQuery.isLoading ? (
                <View style={styles.empty}>
                  <ActivityIndicator color={palette.accent} />
                </View>
              ) : (
                <View style={styles.empty}>
                  <Ionicons name="bookmark-outline" size={40} color={palette.textMuted} />
                  <Text style={[styles.emptyTitle, { color: palette.text }]}>
                    {itemFilter === 'ALL' ? 'This list is empty' : `No ${itemFilter}s in this list`}
                  </Text>
                  <Text style={[styles.emptySub, { color: palette.textMuted }]}>
                    Tap the bookmark icon on any Commission Service or Shop Product to add it to
                    &quot;{selectedList.name}&quot;.
                  </Text>
                </View>
              )
            }
          />
        </ListViewabilityProvider>

        <ScrollToTopButton
          visible={showScrollTop}
          onPress={() => itemsRef.current?.scrollToOffset({ offset: 0, animated: true })}
        />
      </SafeAreaView>
    );
  }

  // Overview Mode: All VGen Public & Private Saved Lists
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={['top']}>
      <View style={styles.topHeaderRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.heading, { color: palette.text }]}>Saved Lists</Text>
          <Text style={[styles.subheading, { color: palette.textMuted }]}>
            {allLists.length} {allLists.length === 1 ? 'list' : 'lists'}
            {user?.handle ? ` · @${user.handle}` : ''} · Synced with VGen
          </Text>
        </View>
        <Pressable
          onPress={openCreateList}
          style={[styles.newListPill, { backgroundColor: palette.accent }]}
        >
          <Ionicons name="add" size={17} color={palette.accentText} />
          <Text style={[styles.newListPillText, { color: palette.accentText }]}>New List</Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterWrap}
        contentContainerStyle={styles.filterRow}
      >
        {(
          [
            { key: 'ALL', label: `All (${allLists.length})` },
            { key: 'PUBLIC', label: `Public (${publicCount})` },
            { key: 'PRIVATE', label: `Private (${privateCount})` },
          ] as const
        ).map((tab) => {
          const active = visibilityFilter === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setVisibilityFilter(tab.key)}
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
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ListViewabilityProvider tracker={listsViewability.tracker}>
        <FlatList
          ref={listsRef}
          data={filteredLists}
          keyExtractor={listCardKeyExtractor}
          viewabilityConfig={listsViewability.viewabilityConfig}
          onViewableItemsChanged={listsViewability.onViewableItemsChanged}
          contentContainerStyle={styles.listContent}
          onScroll={handleScroll}
          scrollEventThrottle={32}
          refreshControl={
            <RefreshControl
              refreshing={listsQuery.isRefetching}
              onRefresh={() => {
                void listsQuery.refetch();
              }}
              tintColor={palette.accent}
            />
          }
          renderItem={renderOverviewCard}
          ListEmptyComponent={
            listsQuery.isLoading ? (
              <View style={styles.empty}>
                <ActivityIndicator color={palette.accent} />
              </View>
            ) : listsQuery.isError ? (
              <View style={styles.empty}>
                <Ionicons name="cloud-offline-outline" size={38} color={palette.textMuted} />
                <Text style={[styles.emptyTitle, { color: palette.text }]}>
                  Could not load your VGen lists
                </Text>
                <Pressable
                  onPress={() => {
                    void listsQuery.refetch();
                  }}
                  style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                >
                  <Ionicons name="refresh" size={16} color={palette.accentText} />
                  <Text style={[styles.primaryBtnText, { color: palette.accentText }]}>Retry</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.empty}>
                <Ionicons name="bookmarks-outline" size={42} color={palette.textMuted} />
                <Text style={[styles.emptyTitle, { color: palette.text }]}>
                  {visibilityFilter === 'ALL'
                    ? 'No VGen saved lists yet'
                    : `No ${visibilityFilter.toLowerCase()} lists yet`}
                </Text>
                <Text style={[styles.emptySub, { color: palette.textMuted }]}>
                  Create a public or private list to bookmark commission services and shop items
                  across your VGen account.
                </Text>
                <Pressable
                  onPress={openCreateList}
                  style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                >
                  <Ionicons name="add" size={18} color={palette.accentText} />
                  <Text style={[styles.primaryBtnText, { color: palette.accentText }]}>
                    Create your first list
                  </Text>
                </Pressable>
              </View>
            )
          }
        />
      </ListViewabilityProvider>

      <ScrollToTopButton
        visible={showScrollTop}
        onPress={() => listsRef.current?.scrollToOffset({ offset: 0, animated: true })}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  topHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  heading: { fontSize: 22, fontWeight: '900' },
  subheading: { fontSize: 12, marginTop: 2 },
  newListPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  newListPillText: { fontSize: 12, fontWeight: '900' },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailHeading: { fontSize: 18, fontWeight: '900', flexShrink: 1 },
  detailSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  filterWrap: { flexGrow: 0, marginBottom: SPACING.sm },
  filterRow: { paddingHorizontal: SPACING.md, gap: 8, paddingVertical: 6, alignItems: 'center' },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 34,
    justifyContent: 'center',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  chipText: { fontSize: 12, lineHeight: 16, fontWeight: '700' },
  listContent: {
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.xxl,
    gap: SPACING.md,
  },
  listCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  collageRow: {
    flexDirection: 'row',
    width: '100%',
    aspectRatio: 16 / 6.5,
    position: 'relative',
  },
  collageSlot: {
    flex: 1,
    height: '100%',
    overflow: 'hidden',
  },
  collageEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fillImg: {
    width: '100%',
    height: '100%',
  },
  visBadgeOverlay: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  visBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  listCardBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
  },
  listCardTitle: {
    fontSize: 16,
    fontWeight: '900',
  },
  listCardSub: {
    fontSize: 12,
    fontWeight: '600',
  },
  listCardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serviceCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  serviceMediaWrap: {
    width: '100%',
    aspectRatio: 16 / 9,
    position: 'relative',
  },
  topLeftOverlay: {
    position: 'absolute',
    top: 10,
    left: 10,
  },
  bottomRightOverlay: {
    position: 'absolute',
    bottom: 10,
    right: 10,
  },
  serviceBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
  },
  serviceTitle: {
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 20,
  },
  serviceMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  compactCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  compactMediaWrap: {
    width: 120,
    height: 120,
    aspectRatio: 1,
  },
  compactBody: {
    flex: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    justifyContent: 'center',
    gap: 5,
  },
  compactTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pillCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inlineKindPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  kindPillText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  compactTitle: {
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 19,
  },
  compactFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  compactTrashBtn: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardSubtitle: {
    fontSize: 12,
    flexShrink: 1,
  },
  pricePair: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
  },
  priceText: {
    fontSize: 13,
    fontWeight: '800',
  },
  strikeText: {
    fontSize: 11,
    textDecorationLine: 'line-through',
  },
  mediaPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trashBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gate: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
    gap: SPACING.sm,
  },
  gateIcon: {
    width: 68,
    height: 68,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
  },
  empty: {
    alignItems: 'center',
    paddingTop: 64,
    paddingHorizontal: SPACING.xl,
    gap: SPACING.sm,
  },
  emptyTitle: { fontSize: 17, fontWeight: '800', textAlign: 'center' },
  emptySub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: RADIUS.pill,
    marginTop: SPACING.sm,
  },
  primaryBtnText: { fontSize: 14, fontWeight: '800' },
});
