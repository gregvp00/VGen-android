import {
  isVGenError,
  isVideoMediaUrl,
  VGEN_HOSTS,
  type NotificationCategory,
  type VGenNotificationItem,
} from '@vgen/sdk';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Stack, useFocusEffect, useRouter, type Href } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { AutoplayVideo } from '../src/components/AutoplayVideo';
import { ScrollToTopButton } from '../src/components/ScrollToTopButton';
import { useNotifications } from '../src/hooks/useVGenQueries';
import { ListViewabilityProvider, useListViewability } from '../src/media/viewability';
import { useAuth, useVGenClient } from '../src/sdk/VGenClientProvider';
import { RADIUS, SPACING } from '../src/theme/tokens';
import { useTheme } from '../src/theme/ThemeProvider';
import { openInVGenBrowser } from '../src/utils/openWeb';

const SHOP_ACTIVITY_CODES = new Set([136, 137, 138, 140, 141, 143, 150, 152, 156, 157]);

function isShopNotification(item: VGenNotificationItem): boolean {
  return (
    item.category === 'SHOP' ||
    item.inAppTarget?.kind === 'product' ||
    (item.activityCode !== null && SHOP_ACTIVITY_CODES.has(item.activityCode))
  );
}

const CATEGORIES: readonly { key: NotificationCategory; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'ARTIST', label: 'Commissions' },
  { key: 'SHOP', label: 'Shop' },
  { key: 'MY_REQUESTS', label: 'My Requests' },
  { key: 'MY_ORDERS', label: 'My Orders' },
  { key: 'UPDATES', label: 'Updates' },
  { key: 'CHALLENGES', label: 'Challenges' },
];

function formatRelativeTime(iso: string | null): string | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return null;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString();
}

export default function NotificationsScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const { isSignedIn } = useAuth();
  const client = useVGenClient();
  const queryClient = useQueryClient();

  const [category, setCategory] = useState<NotificationCategory>('ALL');
  const [markingAll, setMarkingAll] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const showScrollTopRef = useRef(false);
  const listRef = useRef<FlatList<VGenNotificationItem>>(null);
  const viewability = useListViewability<VGenNotificationItem>((item) => item.id);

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

  const query = useNotifications(category);
  const refetchRef = useRef(query.refetch);
  refetchRef.current = query.refetch;
  const items = query.data ?? [];
  const hasUnread = items.some((n) => !n.isRead);
  const isAuthExpired =
    query.isError && isVGenError(query.error) && query.error.code === 'AUTH_REQUIRED';

  useFocusEffect(
    useCallback(() => {
      if (isSignedIn) {
        void refetchRef.current();
      }
    }, [isSignedIn]),
  );

  const handleMarkAllRead = async () => {
    if (markingAll) return;
    setMarkingAll(true);
    try {
      await client.account.markNotificationsRead({ markAll: true });
      await queryClient.invalidateQueries({ queryKey: ['vgen', 'account', 'notifications'] });
    } finally {
      setMarkingAll(false);
    }
  };

  const handleOpenNotification = (item: VGenNotificationItem) => {
    if (!item.isRead) {
      void client.account
        .markNotificationsRead({ notificationIds: [item.id] })
        .then(() =>
          queryClient.invalidateQueries({ queryKey: ['vgen', 'account', 'notifications'] }),
        );
    }

    const target = item.inAppTarget;
    if (target) {
      if (target.kind === 'artist') {
        router.push({ pathname: '/artist/[handle]', params: { handle: target.handle } });
        return;
      }
      if (target.kind === 'service' && target.id) {
        router.push({
          pathname: '/service/[handle]/[slug]/[id]',
          params: { handle: target.handle, slug: target.slug ?? 'service', id: target.id },
        });
        return;
      }
      if (target.kind === 'product' && target.id) {
        router.push({
          pathname: '/product/[handle]/[slug]/[id]',
          params: { handle: target.handle, slug: target.slug ?? 'product', id: target.id },
        });
        return;
      }
      if (target.kind === 'showcase' && target.id) {
        router.push({
          pathname: '/showcase/[handle]/[slug]/[id]',
          params: { handle: target.handle, slug: target.slug ?? 'artwork', id: target.id },
        });
        return;
      }
    }

    openInVGenBrowser(item.targetUrl);
  };

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <Stack.Screen
        options={{
          title: 'Notifications',
          headerRight: () =>
            isSignedIn && hasUnread ? (
              <Pressable
                hitSlop={8}
                disabled={markingAll}
                onPress={() => {
                  void handleMarkAllRead();
                }}
              >
                <Text style={[styles.headerAction, { color: palette.accent }]}>
                  {markingAll ? 'Marking...' : 'Mark all read'}
                </Text>
              </Pressable>
            ) : null,
        }}
      />

      {!isSignedIn || isAuthExpired ? (
        <View style={styles.gate}>
          <View
            style={[
              styles.iconCircle,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Ionicons name="notifications-outline" size={32} color={palette.accent} />
          </View>
          <Text style={[styles.emptyTitle, { color: palette.text }]}>
            {isAuthExpired ? 'Your VGen session expired' : 'Sign in to view notifications'}
          </Text>
          <Text style={[styles.emptySub, { color: palette.textMuted }]}>
            {isAuthExpired
              ? 'Sign in again to refresh your session and load your notifications.'
              : 'Connect your VGen account to see commission updates, shop sales, artist openings, and order alerts.'}
          </Text>
          <Pressable
            onPress={() => router.push('/auth/login' as Href)}
            style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
          >
            <Ionicons name="log-in-outline" size={18} color={palette.accentText} />
            <Text style={[styles.primaryBtnText, { color: palette.accentText }]}>
              {isAuthExpired ? 'Refresh VGen Session' : 'Sign in to VGen'}
            </Text>
          </Pressable>
        </View>
      ) : (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.filterWrap}
            contentContainerStyle={styles.filterRow}
          >
            {CATEGORIES.map((cat) => {
              const active = category === cat.key;
              return (
                <Pressable
                  key={cat.key}
                  onPress={() => setCategory(cat.key)}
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

          <ListViewabilityProvider tracker={viewability.tracker}>
          <FlatList
            ref={listRef}
            data={items}
            keyExtractor={(item) => item.id}
            viewabilityConfig={viewability.viewabilityConfig}
            onViewableItemsChanged={viewability.onViewableItemsChanged}
            contentContainerStyle={styles.listContent}
            onScroll={handleScroll}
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
            renderItem={({ item }) => {
              const timeLabel = formatRelativeTime(item.createdAt);
              const isShop = isShopNotification(item);
              const mediaRatio =
                item.previewImageWidth && item.previewImageHeight
                  ? Math.max(0.6, Math.min(2.0, item.previewImageWidth / item.previewImageHeight))
                  : 16 / 10;

              if (isShop) {
                return (
                  <Pressable
                    onPress={() => handleOpenNotification(item)}
                    style={({ pressed }) => [
                      styles.shopCard,
                      {
                        backgroundColor: item.isRead ? palette.surface : palette.surfaceElevated,
                        borderColor: item.isRead ? palette.border : palette.primary,
                        borderLeftColor: palette.primary,
                        opacity: pressed ? 0.92 : 1,
                      },
                    ]}
                  >
                    <View style={styles.shopLeft}>
                      <View style={styles.shopTagRow}>
                        <View
                          style={[
                            styles.shopBadge,
                            { backgroundColor: palette.surfaceElevated, borderColor: palette.primary },
                          ]}
                        >
                          <Ionicons name="bag-handle" size={10} color={palette.primary} />
                          <Text style={[styles.shopBadgeText, { color: palette.primary }]}>
                            SHOP
                          </Text>
                        </View>
                        {timeLabel && (
                          <Text style={[styles.timeText, { color: palette.textMuted, marginTop: 0 }]}>
                            {timeLabel}
                          </Text>
                        )}
                        {!item.isRead && (
                          <View style={[styles.unreadDot, { backgroundColor: palette.accent }]} />
                        )}
                      </View>

                      <View style={styles.shopTitleRow}>
                        {item.actorAvatarUrl && (
                          <Image
                            source={{ uri: item.actorAvatarUrl }}
                            style={styles.shopAvatar}
                            contentFit="cover"
                          />
                        )}
                        <Text
                          numberOfLines={2}
                          style={[styles.shopTitle, { color: palette.text }]}
                        >
                          {item.title}
                        </Text>
                      </View>

                      {item.body.length > 0 && (
                        <Text
                          numberOfLines={2}
                          style={[styles.shopText, { color: palette.textSecondary }]}
                        >
                          {item.body}
                        </Text>
                      )}
                    </View>

                    {item.previewImageUrl && (
                      isVideoMediaUrl(item.previewImageUrl) ? (
                        <View
                          style={[
                            styles.shopThumb,
                            {
                              backgroundColor: palette.surfaceElevated,
                              borderColor: palette.border,
                              overflow: 'hidden',
                            },
                          ]}
                        >
                          <AutoplayVideo
                            uri={item.previewImageUrl}
                            contentFit="cover"
                            viewabilityKey={item.id}
                          />
                        </View>
                      ) : (
                        <Image
                          source={{ uri: item.previewImageUrl }}
                          style={[
                            styles.shopThumb,
                            {
                              backgroundColor: palette.surfaceElevated,
                              borderColor: palette.border,
                            },
                          ]}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                          allowDownscaling
                          autoplay
                          transition={120}
                        />
                      )
                    )}
                  </Pressable>
                );
              }

              return (
                <Pressable
                  onPress={() => handleOpenNotification(item)}
                  style={({ pressed }) => [
                    styles.card,
                    {
                      backgroundColor: item.isRead ? palette.surface : palette.surfaceElevated,
                      borderColor: item.isRead ? palette.border : palette.accent,
                      opacity: pressed ? 0.92 : 1,
                    },
                  ]}
                >
                  <View style={styles.cardHeader}>
                    {item.actorAvatarUrl ? (
                      <Image
                        source={{ uri: item.actorAvatarUrl }}
                        style={styles.avatar}
                        contentFit="cover"
                      />
                    ) : (
                      <View
                        style={[
                          styles.avatarPlaceholder,
                          { backgroundColor: palette.surface, borderColor: palette.border },
                        ]}
                      >
                        <Ionicons
                          name={item.isRead ? 'notifications-outline' : 'notifications'}
                          size={18}
                          color={item.isRead ? palette.textMuted : palette.accent}
                        />
                      </View>
                    )}

                    <View style={styles.cardBody}>
                      <View style={styles.cardTopRow}>
                        <Text
                          numberOfLines={2}
                          style={[styles.cardTitle, { color: palette.text }]}
                        >
                          {item.title}
                        </Text>
                        {!item.isRead && (
                          <View style={[styles.unreadDot, { backgroundColor: palette.accent }]} />
                        )}
                      </View>
                      {item.body.length > 0 && (
                        <Text
                          numberOfLines={3}
                          style={[styles.cardText, { color: palette.textSecondary }]}
                        >
                          {item.body}
                        </Text>
                      )}
                      {timeLabel && (
                        <Text style={[styles.timeText, { color: palette.textMuted }]}>
                          {timeLabel}
                        </Text>
                      )}
                    </View>
                  </View>

                  {/* Almost full-width uncropped preview image / animated GIF / WebM */}
                  {item.previewImageUrl && (
                    <View
                      style={[
                        styles.previewWrap,
                        {
                          aspectRatio: mediaRatio,
                          backgroundColor: palette.surfaceElevated,
                          borderColor: palette.border,
                        },
                      ]}
                    >
                      {isVideoMediaUrl(item.previewImageUrl) ? (
                        <AutoplayVideo
                          uri={item.previewImageUrl}
                          contentFit="contain"
                          viewabilityKey={item.id}
                        />
                      ) : (
                        <Image
                          source={{ uri: item.previewImageUrl }}
                          style={styles.previewImage}
                          contentFit="contain"
                          cachePolicy="memory-disk"
                          allowDownscaling
                          autoplay
                          transition={120}
                        />
                      )}
                    </View>
                  )}
                </Pressable>
              );
            }}
            ListEmptyComponent={
              query.isLoading ? (
                <View style={styles.empty}>
                  <ActivityIndicator color={palette.accent} />
                </View>
              ) : query.isError ? (
                <View style={styles.empty}>
                  <Ionicons name="cloud-offline-outline" size={38} color={palette.textMuted} />
                  <Text style={[styles.emptyTitle, { color: palette.text }]}>
                    Could not load notifications
                  </Text>
                  <Text style={[styles.emptySub, { color: palette.textMuted }]}>
                    Check your connection or tap retry to reload.
                  </Text>
                  <Pressable
                    onPress={() => {
                      void query.refetch();
                    }}
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                  >
                    <Ionicons name="refresh" size={16} color={palette.accentText} />
                    <Text style={[styles.primaryBtnText, { color: palette.accentText }]}>
                      Retry
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.empty}>
                  <Ionicons name="notifications-off-outline" size={38} color={palette.textMuted} />
                  <Text style={[styles.emptyTitle, { color: palette.text }]}>Nothing here yet</Text>
                  <Text style={[styles.emptySub, { color: palette.textMuted }]}>
                    When you receive notifications in this category, they will appear here.
                  </Text>
                  <Pressable
                    onPress={() => openInVGenBrowser(`${VGEN_HOSTS.web}/notifications`)}
                    style={[styles.secondaryBtn, { backgroundColor: palette.surfaceElevated }]}
                  >
                    <Ionicons name="open-outline" size={15} color={palette.accent} />
                    <Text style={[styles.secondaryBtnText, { color: palette.accent }]}>
                      Open on VGen Web
                    </Text>
                  </Pressable>
                </View>
              )
            }
          />
          </ListViewabilityProvider>

          <ScrollToTopButton
            visible={showScrollTop}
            onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerAction: { fontSize: 13, fontWeight: '700' },
  filterWrap: { flexGrow: 0, paddingVertical: SPACING.xs },
  filterRow: { paddingHorizontal: SPACING.md, gap: 8, paddingVertical: 4 },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  chipText: { fontSize: 12, fontWeight: '700' },
  listContent: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.xxl,
    gap: SPACING.md,
  },
  card: {
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.pill,
  },
  avatarPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { flex: 1, gap: 4 },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: { fontSize: 14, fontWeight: '800', flex: 1, lineHeight: 19 },
  unreadDot: { width: 9, height: 9, borderRadius: RADIUS.pill },
  cardText: { fontSize: 13, lineHeight: 18 },
  timeText: { fontSize: 11, marginTop: 1 },
  previewWrap: {
    width: '100%',
    maxHeight: 340,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    overflow: 'hidden',
    marginTop: 2,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  shopCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderLeftWidth: 3.5,
  },
  shopLeft: {
    flex: 1,
    gap: 5,
  },
  shopTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  shopBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  shopBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  shopTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  shopAvatar: {
    width: 22,
    height: 22,
    borderRadius: RADIUS.pill,
  },
  shopTitle: {
    fontSize: 13,
    fontWeight: '800',
    flex: 1,
    lineHeight: 18,
  },
  shopText: {
    fontSize: 12,
    lineHeight: 17,
  },
  shopThumb: {
    width: 78,
    height: 78,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  gate: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
    gap: SPACING.sm,
  },
  iconCircle: {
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
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
    marginTop: SPACING.sm,
  },
  secondaryBtnText: { fontSize: 13, fontWeight: '700' },
});
