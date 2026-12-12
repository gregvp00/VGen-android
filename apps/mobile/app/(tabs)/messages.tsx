import {
  isVGenError,
  VGEN_HOSTS,
  type VGenConversationSummary,
  type VGenReportReasonCode,
} from '@vgen/sdk';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ChatOptionsModal,
  ConfirmBlockModal,
  ReportUserModal,
} from '../../src/components/ChatUserModals';
import { ScrollToTopButton } from '../../src/components/ScrollToTopButton';
import { useConversations, useUserBlockStatus } from '../../src/hooks/useVGenQueries';
import { useAuth, useVGenClient } from '../../src/sdk/VGenClientProvider';
import { RADIUS, SPACING } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/ThemeProvider';
import { openInVGenBrowser } from '../../src/utils/openWeb';

type InboxTab = 'active' | 'archived';

function formatMessageTime(iso: string | null): string | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return null;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function MessagesScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const { isSignedIn, user } = useAuth();
  const client = useVGenClient();
  const queryClient = useQueryClient();

  const [inboxTab, setInboxTab] = useState<InboxTab>('active');
  const [queryText, setQueryText] = useState('');
  const [showScrollTop, setShowScrollTop] = useState(false);

  const [actionConv, setActionConv] = useState<VGenConversationSummary | null>(null);
  const [blockTarget, setBlockTarget] = useState<VGenConversationSummary | null>(null);
  const [reportTarget, setReportTarget] = useState<VGenConversationSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const listRef = useRef<FlatList<VGenConversationSummary>>(null);

  const activeQuery = useConversations('active');
  const archivedQuery = useConversations('archived');
  const currentQuery = inboxTab === 'archived' ? archivedQuery : activeQuery;

  const inspectedTargetId =
    actionConv?.participantId ?? blockTarget?.participantId ?? null;
  const blockStatusQuery = useUserBlockStatus(inspectedTargetId);
  const isTargetBlocked = Boolean(blockStatusQuery.data?.isSelfBlocked);

  const refetchActiveRef = useRef(activeQuery.refetch);
  refetchActiveRef.current = activeQuery.refetch;
  const refetchArchivedRef = useRef(archivedQuery.refetch);
  refetchArchivedRef.current = archivedQuery.refetch;

  useFocusEffect(
    useCallback(() => {
      if (isSignedIn) {
        void refetchActiveRef.current();
        void refetchArchivedRef.current();
      }
    }, [isSignedIn]),
  );

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (queryText.length > 0) {
          setQueryText('');
          return true;
        }
        if (inboxTab === 'archived') {
          setInboxTab('active');
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, [inboxTab, queryText]),
  );

  useEffect(() => {
    if (!isSignedIn) return;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refetchActiveRef.current();
        void refetchArchivedRef.current();
      }
    });
    return () => sub.remove();
  }, [isSignedIn]);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 3500);
    return () => clearTimeout(t);
  }, [feedback]);

  const activeList = activeQuery.data ?? [];
  const archivedList = archivedQuery.data ?? [];
  const visibleList = inboxTab === 'archived' ? archivedList : activeList;

  const totalUnread = useMemo(
    () => activeList.reduce((sum, c) => sum + (c.unreadCount || 0), 0),
    [activeList],
  );

  const filteredConversations = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return visibleList;
    return visibleList.filter(
      (c) =>
        c.participantName.toLowerCase().includes(q) ||
        (c.participantHandle && c.participantHandle.toLowerCase().includes(q)) ||
        c.lastMessagePreview.toLowerCase().includes(q),
    );
  }, [visibleList, queryText]);

  const isAuthExpired =
    currentQuery.isError &&
    isVGenError(currentQuery.error) &&
    currentQuery.error.code === 'AUTH_REQUIRED';

  const openThread = (item: VGenConversationSummary) => {
    router.push({
      pathname: '/messages/[channelType]/[channelId]',
      params: {
        channelType: item.channelType,
        channelId: item.channelId,
        name: item.participantName,
        handle: item.participantHandle ?? '',
        avatar: item.participantAvatarUrl ?? '',
        participantId: item.participantId ?? '',
      },
    });
  };

  const invalidateConversations = async () => {
    await queryClient.invalidateQueries({ queryKey: ['vgen', 'account', 'conversations'] });
  };

  const handleTogglePin = async (item: VGenConversationSummary) => {
    if (busy) return;
    setBusy(true);
    try {
      await client.account.setConversationPinned({
        channelType: item.channelType,
        channelId: item.channelId,
        pinned: !item.isPinned,
      });
      await invalidateConversations();
      setFeedback(item.isPinned ? 'Chat unpinned.' : 'Chat pinned to top.');
    } catch {
      setFeedback('Could not update pin state.');
    } finally {
      setBusy(false);
      setActionConv(null);
    }
  };

  const handleToggleArchive = async (item: VGenConversationSummary) => {
    if (busy) return;
    setBusy(true);
    const nextArchived = !item.isArchived;
    try {
      await client.account.setConversationArchived({
        channelType: item.channelType,
        channelId: item.channelId,
        archived: nextArchived,
      });
      await invalidateConversations();
      setFeedback(
        nextArchived
          ? `Archived chat with ${item.participantName}.`
          : `Moved ${item.participantName} back to Active.`,
      );
    } catch {
      setFeedback('Could not update archive state.');
    } finally {
      setBusy(false);
      setActionConv(null);
    }
  };

  const handleConfirmBlock = async () => {
    if (!blockTarget?.participantId || busy) return;
    setBusy(true);
    const nextBlocked = !isTargetBlocked;
    try {
      await client.account.setUserBlocked({
        targetUserId: blockTarget.participantId,
        blocked: nextBlocked,
      });
      await queryClient.invalidateQueries({
        queryKey: ['vgen', 'account', 'block-status', blockTarget.participantId],
      });
      await invalidateConversations();
      const label = blockTarget.participantHandle
        ? `@${blockTarget.participantHandle}`
        : blockTarget.participantName;
      setFeedback(nextBlocked ? `Blocked ${label}.` : `Unblocked ${label}.`);
      setBlockTarget(null);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not update block status.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitReport = async (reason: VGenReportReasonCode, details: string) => {
    if (!reportTarget?.participantId || busy) return;
    setBusy(true);
    setReportError(null);
    try {
      await client.account.reportUser({
        targetUserId: reportTarget.participantId,
        reason,
        details,
      });
      const label = reportTarget.participantHandle
        ? `@${reportTarget.participantHandle}`
        : reportTarget.participantName;
      setReportTarget(null);
      setFeedback(`Report submitted for ${label}.`);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Could not submit report.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={[styles.heading, { color: palette.text }]}>Messages</Text>
          <Text style={[styles.subheading, { color: palette.textMuted }]}>
            {isSignedIn
              ? totalUnread > 0
                ? `${totalUnread} unread · @${user?.handle}`
                : `${activeList.length} active${archivedList.length > 0 ? ` · ${archivedList.length} archived` : ''} · @${user?.handle}`
              : 'Direct messages with VGen artists and clients'}
          </Text>
        </View>
      </View>

      {!isSignedIn || isAuthExpired ? (
        <View style={styles.gate}>
          <View
            style={[
              styles.iconCircle,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={32} color={palette.accent} />
          </View>
          <Text style={[styles.emptyTitle, { color: palette.text }]}>
            {isAuthExpired ? 'Your VGen session expired' : 'Sign in to view Messages'}
          </Text>
          <Text style={[styles.emptySub, { color: palette.textMuted }]}>
            {isAuthExpired
              ? 'Sign in again to reconnect to VGen Direct Messages.'
              : 'Connect your VGen account to read and reply to artist and client messages natively.'}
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
          {/* Active / Archived Tabs */}
          <View style={styles.tabsRow}>
            {(
              [
                {
                  key: 'active',
                  label: activeList.length > 0 ? `Active (${activeList.length})` : 'Active',
                  icon: 'chatbubble-ellipses-outline',
                },
                {
                  key: 'archived',
                  label:
                    archivedList.length > 0 ? `Archived (${archivedList.length})` : 'Archived',
                  icon: 'archive-outline',
                },
              ] as const
            ).map((tab) => {
              const active = inboxTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setInboxTab(tab.key)}
                  style={[
                    styles.segmentPill,
                    {
                      backgroundColor: active ? palette.accent : palette.surface,
                      borderColor: active ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={tab.icon}
                    size={14}
                    color={active ? palette.accentText : palette.textSecondary}
                  />
                  <Text
                    style={[
                      styles.segmentText,
                      { color: active ? palette.accentText : palette.textSecondary },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {feedback && (
            <View
              style={[
                styles.feedbackBar,
                { backgroundColor: palette.surfaceElevated, borderColor: palette.accent },
              ]}
            >
              <Ionicons name="checkmark-circle" size={16} color={palette.accent} />
              <Text style={[styles.feedbackText, { color: palette.text }]}>{feedback}</Text>
            </View>
          )}

          {visibleList.length > 0 && (
            <View style={styles.searchWrap}>
              <View
                style={[
                  styles.searchBox,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Ionicons name="search" size={16} color={palette.textMuted} />
                <TextInput
                  value={queryText}
                  onChangeText={setQueryText}
                  placeholder={
                    inboxTab === 'archived'
                      ? 'Filter archived chats...'
                      : 'Filter conversations...'
                  }
                  placeholderTextColor={palette.textMuted}
                  style={[styles.searchInput, { color: palette.text }]}
                />
                {queryText.length > 0 && (
                  <Pressable onPress={() => setQueryText('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={16} color={palette.textMuted} />
                  </Pressable>
                )}
              </View>
            </View>
          )}

          <FlatList
            ref={listRef}
            data={filteredConversations}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            onScroll={(e) => {
              const y = e.nativeEvent.contentOffset.y;
              if (y > 420 && !showScrollTop) setShowScrollTop(true);
              else if (y < 260 && showScrollTop) setShowScrollTop(false);
            }}
            scrollEventThrottle={32}
            refreshControl={
              <RefreshControl
                refreshing={currentQuery.isRefetching}
                onRefresh={() => {
                  void activeQuery.refetch();
                  void archivedQuery.refetch();
                }}
                tintColor={palette.accent}
              />
            }
            renderItem={({ item }) => {
              const timeLabel = formatMessageTime(item.updatedAt);
              const hasUnread = item.unreadCount > 0;
              return (
                <Pressable
                  onPress={() => openThread(item)}
                  onLongPress={() => setActionConv(item)}
                  delayLongPress={300}
                  style={({ pressed }) => [
                    styles.card,
                    {
                      backgroundColor: hasUnread ? palette.surfaceElevated : palette.surface,
                      borderColor: hasUnread ? palette.accent : palette.border,
                      opacity: pressed ? 0.9 : 1,
                    },
                  ]}
                >
                  <View style={styles.avatarWrap}>
                    {item.participantAvatarUrl ? (
                      <Image
                        source={{ uri: item.participantAvatarUrl }}
                        style={styles.avatar}
                        contentFit="cover"
                      />
                    ) : (
                      <View
                        style={[
                          styles.avatarPlaceholder,
                          { backgroundColor: palette.surfaceElevated, borderColor: palette.border },
                        ]}
                      >
                        <Ionicons name="person" size={20} color={palette.textMuted} />
                      </View>
                    )}
                    {item.participantOnline && (
                      <View
                        style={[
                          styles.onlineDot,
                          { backgroundColor: palette.accent, borderColor: palette.surface },
                        ]}
                      />
                    )}
                  </View>

                  <View style={styles.meta}>
                    <View style={styles.topRow}>
                      <View style={styles.nameRow}>
                        {item.isPinned && (
                          <Ionicons name="pin" size={12} color={palette.accent} />
                        )}
                        <Text numberOfLines={1} style={[styles.name, { color: palette.text }]}>
                          {item.participantName}
                        </Text>
                        {item.participantHandle &&
                          item.participantHandle.toLowerCase() !==
                            item.participantName.toLowerCase() && (
                            <Text
                              numberOfLines={1}
                              style={[styles.handle, { color: palette.textMuted }]}
                            >
                              @{item.participantHandle}
                            </Text>
                          )}
                      </View>
                      {timeLabel && (
                        <Text
                          style={[
                            styles.time,
                            { color: hasUnread ? palette.accent : palette.textMuted },
                          ]}
                        >
                          {timeLabel}
                        </Text>
                      )}
                    </View>

                    <View style={styles.bottomRow}>
                      <Text
                        numberOfLines={2}
                        style={[
                          styles.preview,
                          {
                            color: hasUnread ? palette.text : palette.textSecondary,
                            fontWeight: hasUnread ? '600' : '400',
                          },
                        ]}
                      >
                        {item.lastMessageIsOwn
                          ? `You: ${item.lastMessagePreview}`
                          : item.lastMessagePreview}
                      </Text>

                      {hasUnread && (
                        <View style={[styles.unreadPill, { backgroundColor: palette.accent }]}>
                          <Text style={[styles.unreadPillText, { color: palette.accentText }]}>
                            {item.unreadCount > 99 ? '99+' : item.unreadCount}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>

                  <Pressable
                    hitSlop={10}
                    accessibilityLabel={`Options for ${item.participantName}`}
                    onPress={() => setActionConv(item)}
                    style={styles.moreBtn}
                  >
                    <Ionicons name="ellipsis-vertical" size={18} color={palette.textMuted} />
                  </Pressable>
                </Pressable>
              );
            }}
            ListEmptyComponent={
              currentQuery.isLoading ? (
                <View style={styles.empty}>
                  <ActivityIndicator color={palette.accent} />
                </View>
              ) : currentQuery.isError ? (
                <View style={styles.empty}>
                  <Ionicons name="cloud-offline-outline" size={38} color={palette.textMuted} />
                  <Text style={[styles.emptyTitle, { color: palette.text }]}>
                    Could not load messages
                  </Text>
                  <Text style={[styles.emptySub, { color: palette.textMuted }]}>
                    Check your connection or tap retry to reconnect to VGen chat.
                  </Text>
                  <Pressable
                    onPress={() => {
                      void currentQuery.refetch();
                    }}
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                  >
                    <Ionicons name="refresh" size={16} color={palette.accentText} />
                    <Text style={[styles.primaryBtnText, { color: palette.accentText }]}>
                      Retry
                    </Text>
                  </Pressable>
                </View>
              ) : queryText.trim().length > 0 ? (
                <View style={styles.empty}>
                  <Ionicons name="search-outline" size={34} color={palette.textMuted} />
                  <Text style={[styles.emptyTitle, { color: palette.text }]}>
                    No matching conversations
                  </Text>
                  <Text style={[styles.emptySub, { color: palette.textMuted }]}>
                    Try another artist name or message keyword.
                  </Text>
                </View>
              ) : inboxTab === 'archived' ? (
                <View style={styles.empty}>
                  <Ionicons name="archive-outline" size={38} color={palette.textMuted} />
                  <Text style={[styles.emptyTitle, { color: palette.text }]}>
                    No archived chats
                  </Text>
                  <Text style={[styles.emptySub, { color: palette.textMuted }]}>
                    Archive any conversation from its menu (⋮) to move it here and mute its notifications.
                  </Text>
                </View>
              ) : (
                <View style={styles.empty}>
                  <Ionicons name="chatbubbles-outline" size={38} color={palette.textMuted} />
                  <Text style={[styles.emptyTitle, { color: palette.text }]}>No messages yet</Text>
                  <Text style={[styles.emptySub, { color: palette.textMuted }]}>
                    Conversations with artists and clients on VGen will appear here automatically.
                  </Text>
                  <Pressable
                    onPress={() => openInVGenBrowser(`${VGEN_HOSTS.web}/messages`)}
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

          <ScrollToTopButton
            visible={showScrollTop}
            onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
          />

          <ChatOptionsModal
            visible={Boolean(actionConv)}
            participantName={actionConv?.participantName ?? ''}
            participantHandle={actionConv?.participantHandle ?? null}
            isPinned={Boolean(actionConv?.isPinned)}
            isArchived={Boolean(actionConv?.isArchived || inboxTab === 'archived')}
            isBlocked={isTargetBlocked}
            canBlockOrReport={Boolean(actionConv?.participantId)}
            busy={busy}
            onClose={() => setActionConv(null)}
            onViewProfile={
              actionConv?.participantHandle
                ? () => {
                    const handle = actionConv.participantHandle!;
                    setActionConv(null);
                    router.push({ pathname: '/artist/[handle]', params: { handle } });
                  }
                : undefined
            }
            onTogglePin={() => {
              if (actionConv) void handleTogglePin(actionConv);
            }}
            onToggleArchive={() => {
              if (actionConv) void handleToggleArchive(actionConv);
            }}
            onPressBlock={() => {
              const target = actionConv;
              setActionConv(null);
              if (target) setBlockTarget(target);
            }}
            onPressReport={() => {
              const target = actionConv;
              setActionConv(null);
              setReportError(null);
              if (target) setReportTarget(target);
            }}
          />

          <ConfirmBlockModal
            visible={Boolean(blockTarget)}
            participantName={blockTarget?.participantName ?? ''}
            participantHandle={blockTarget?.participantHandle ?? null}
            isCurrentlyBlocked={isTargetBlocked}
            submitting={busy}
            onCancel={() => setBlockTarget(null)}
            onConfirm={() => {
              void handleConfirmBlock();
            }}
          />

          <ReportUserModal
            visible={Boolean(reportTarget)}
            participantName={reportTarget?.participantName ?? ''}
            participantHandle={reportTarget?.participantHandle ?? null}
            submitting={busy}
            error={reportError}
            onCancel={() => {
              setReportTarget(null);
              setReportError(null);
            }}
            onSubmit={(reason, details) => {
              void handleSubmitReport(reason, details);
            }}
          />
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xs,
    gap: SPACING.sm,
  },
  headerLeft: { flex: 1 },
  heading: { fontSize: 22, fontWeight: '900' },
  subheading: { fontSize: 12, marginTop: 2 },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    marginBottom: 4,
  },
  segmentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '700',
  },
  feedbackBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: SPACING.md,
    marginBottom: SPACING.xs,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  feedbackText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  searchWrap: {
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 0,
  },
  listContent: {
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.xxl,
    gap: SPACING.sm,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.md,
    paddingLeft: SPACING.md,
    paddingRight: SPACING.xs,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  avatarWrap: {
    position: 'relative',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.pill,
  },
  avatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  onlineDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 13,
    height: 13,
    borderRadius: RADIUS.pill,
    borderWidth: 2,
  },
  meta: {
    flex: 1,
    gap: 4,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
  },
  name: {
    fontSize: 14,
    fontWeight: '800',
    flexShrink: 1,
  },
  handle: {
    fontSize: 12,
    flexShrink: 1,
  },
  time: {
    fontSize: 11,
    fontWeight: '600',
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  preview: {
    fontSize: 13,
    lineHeight: 18,
    flex: 1,
  },
  unreadPill: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 7,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadPillText: {
    fontSize: 11,
    fontWeight: '900',
  },
  moreBtn: {
    width: 34,
    height: 36,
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
