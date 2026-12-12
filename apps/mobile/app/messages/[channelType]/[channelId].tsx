import {
  QUICK_REACTION_OPTIONS,
  resolveReactionEmoji,
  VGEN_HOSTS,
  type VGenChatMessage,
  type VGenMessageReaction,
  type VGenOutgoingAttachment,
  type VGenReportReasonCode,
} from '@vgen/sdk';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ChatOptionsModal,
  ConfirmBlockModal,
  ReportUserModal,
} from '../../../src/components/ChatUserModals';
import { EmojiPickerTray } from '../../../src/components/EmojiPickerTray';
import { useConversationThread, useUserBlockStatus } from '../../../src/hooks/useVGenQueries';
import { useVGenClient } from '../../../src/sdk/VGenClientProvider';
import { RADIUS, SPACING } from '../../../src/theme/tokens';
import { useTheme } from '../../../src/theme/ThemeProvider';
import { openInVGenBrowser } from '../../../src/utils/openWeb';

interface PendingAttachment {
  readonly localId: string;
  readonly kind: 'image' | 'file';
  readonly uri: string;
  readonly fileName: string;
  readonly mimeType: string;
  readonly fileSize: number | null;
}

function formatBubbleTime(iso: string | null): string | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return null;
  const d = new Date(ts);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const hm = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  if (sameDay) return hm;
  const datePart = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return `${datePart} · ${hm}`;
}

function formatFileSize(bytes: number | null): string | null {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function inferMimeType(fileName: string, fallback: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.zip')) return 'application/zip';
  return fallback;
}

function toggleReactionLocally(
  reactions: readonly VGenMessageReaction[],
  reactionType: string,
): VGenMessageReaction[] {
  const existing = reactions.find((r) => r.type === reactionType);
  if (existing) {
    if (existing.isOwn) {
      const nextCount = existing.count - 1;
      if (nextCount <= 0) {
        return reactions.filter((r) => r.type !== reactionType);
      }
      return reactions.map((r) =>
        r.type === reactionType ? { ...r, count: nextCount, isOwn: false } : r,
      );
    }
    return reactions.map((r) =>
      r.type === reactionType ? { ...r, count: r.count + 1, isOwn: true } : r,
    );
  }
  return [
    ...reactions,
    {
      type: reactionType,
      emoji: resolveReactionEmoji(reactionType),
      count: 1,
      isOwn: true,
    },
  ];
}

function previewForMessage(msg: VGenChatMessage): string {
  if (msg.text.length > 0) return msg.text;
  if (msg.attachments.length > 0) {
    const first = msg.attachments[0];
    if (first?.type === 'image' || first?.imageUrl) {
      return msg.attachments.length > 1 ? `${msg.attachments.length} photos` : 'Photo';
    }
    return first?.title ?? 'Attachment';
  }
  return 'Message';
}

export default function ChatThreadScreen() {
  const params = useLocalSearchParams<{
    channelType: string;
    channelId: string;
    name?: string;
    handle?: string;
    avatar?: string;
    participantId?: string;
  }>();
  const channelType = typeof params.channelType === 'string' ? params.channelType : 'messaging';
  const channelId = typeof params.channelId === 'string' ? params.channelId : '';

  const router = useRouter();
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const client = useVGenClient();
  const queryClient = useQueryClient();

  const [draft, setDraft] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<readonly PendingAttachment[]>([]);
  const [replyingTo, setReplyingTo] = useState<VGenChatMessage | null>(null);
  const [selectedMessage, setSelectedMessage] = useState<VGenChatMessage | null>(null);
  const [pinnedExpanded, setPinnedExpanded] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [sending, setSending] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [olderMessages, setOlderMessages] = useState<readonly VGenChatMessage[]>([]);
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [hasMoreOlder, setHasMoreOlder] = useState<boolean | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [optimisticMessages, setOptimisticMessages] = useState<readonly VGenChatMessage[]>([]);
  const [messageOverrides, setMessageOverrides] = useState<Record<string, VGenChatMessage>>({});
  const [convPinOverride, setConvPinOverride] = useState<boolean | null>(null);
  const [convArchiveOverride, setConvArchiveOverride] = useState<boolean | null>(null);
  const [showChatOptions, setShowChatOptions] = useState(false);
  const [showBlockModal, setShowBlockModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [modBusy, setModBusy] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  const listRef = useRef<FlatList<VGenChatMessage>>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const markedReadRef = useRef(false);

  const threadQuery = useConversationThread(channelType, channelId);
  const conversation = threadQuery.data?.conversation;
  const isConvPinned = convPinOverride !== null ? convPinOverride : Boolean(conversation?.isPinned);
  const isConvArchived =
    convArchiveOverride !== null ? convArchiveOverride : Boolean(conversation?.isArchived);

  const participantId =
    conversation?.participantId ||
    (typeof params.participantId === 'string' && params.participantId.length > 0
      ? params.participantId
      : null);
  const blockStatusQuery = useUserBlockStatus(participantId);
  const isSelfBlocked = Boolean(blockStatusQuery.data?.isSelfBlocked);
  const isOtherBlocked = Boolean(blockStatusQuery.data?.isOtherBlocked);
  const isChatBlocked = isSelfBlocked || isOtherBlocked;

  useEffect(() => {
    if (!infoNotice) return;
    const t = setTimeout(() => setInfoNotice(null), 3500);
    return () => clearTimeout(t);
  }, [infoNotice]);

  const participantName =
    conversation?.participantName || (typeof params.name === 'string' && params.name) || 'Messages';
  const participantHandle =
    conversation?.participantHandle ||
    (typeof params.handle === 'string' && params.handle.length > 0 ? params.handle : null);
  const participantAvatar =
    conversation?.participantAvatarUrl ||
    (typeof params.avatar === 'string' && params.avatar.length > 0 ? params.avatar : null);

  // Mark conversation as read once thread loads (and whenever unreadCount > 0 on refresh).
  useEffect(() => {
    if (!channelId || !threadQuery.data) return;
    if (!markedReadRef.current || (conversation && conversation.unreadCount > 0)) {
      markedReadRef.current = true;
      void client.account
        .markConversationRead({ channelType, channelId })
        .then((ok) => {
          if (ok) {
            void queryClient.invalidateQueries({ queryKey: ['vgen', 'account', 'conversations'] });
          }
        });
    }
  }, [channelId, channelType, client, conversation, queryClient, threadQuery.data]);

  const messages = useMemo<readonly VGenChatMessage[]>(() => {
    const serverMsgs = threadQuery.data?.messages ?? [];
    const seen = new Set<string>();
    const combined: VGenChatMessage[] = [];
    for (const raw of [...olderMessages, ...serverMsgs, ...optimisticMessages]) {
      const m = messageOverrides[raw.id] ?? raw;
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      combined.push(m);
    }
    combined.sort((a, b) => {
      const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
      const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
      return ta - tb;
    });
    return combined;
  }, [messageOverrides, olderMessages, optimisticMessages, threadQuery.data?.messages]);

  const pinnedMessages = useMemo<readonly VGenChatMessage[]>(() => {
    const serverPinned = threadQuery.data?.pinnedMessages ?? [];
    const map = new Map<string, VGenChatMessage>();
    for (const pm of serverPinned) {
      const resolved = messageOverrides[pm.id] ?? pm;
      if (resolved.isPinned) {
        map.set(resolved.id, resolved);
      }
    }
    for (const m of messages) {
      if (m.isPinned) {
        map.set(m.id, m);
      } else if (messageOverrides[m.id] && !messageOverrides[m.id]!.isPinned) {
        map.delete(m.id);
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      const ta = a.pinnedAt ? Date.parse(a.pinnedAt) : a.createdAt ? Date.parse(a.createdAt) : 0;
      const tb = b.pinnedAt ? Date.parse(b.pinnedAt) : b.createdAt ? Date.parse(b.createdAt) : 0;
      return tb - ta;
    });
  }, [messageOverrides, messages, threadQuery.data?.pinnedMessages]);

  const canLoadOlder =
    hasMoreOlder !== null ? hasMoreOlder : Boolean(threadQuery.data?.hasMore);

  const handleLoadOlder = useCallback(async () => {
    const cursor = olderCursor ?? threadQuery.data?.oldestMessageId ?? messages[0]?.id ?? null;
    if (!cursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await client.account.getConversationThread({
        channelType,
        channelId,
        limit: 40,
        beforeMessageId: cursor,
      });
      setOlderMessages((prev) => [...page.messages, ...prev]);
      setOlderCursor(page.oldestMessageId);
      setHasMoreOlder(page.hasMore);
    } catch {
      // Keep current messages intact if pagination fails
    } finally {
      setLoadingOlder(false);
    }
  }, [
    channelId,
    channelType,
    client,
    loadingOlder,
    messages,
    olderCursor,
    threadQuery.data?.oldestMessageId,
  ]);

  const scrollToMessageId = useCallback(
    (msgId: string) => {
      const idx = messages.findIndex((m) => m.id === msgId);
      if (idx >= 0) {
        listRef.current?.scrollToIndex({ index: idx, animated: true, viewPosition: 0.4 });
      }
    },
    [messages],
  );

  const handleToggleReaction = useCallback(
    async (msg: VGenChatMessage, reactionType: string) => {
      const alreadyMine = msg.reactions.some((r) => r.type === reactionType && r.isOwn);
      const optimistic: VGenChatMessage = {
        ...msg,
        reactions: toggleReactionLocally(msg.reactions, reactionType),
      };
      setMessageOverrides((prev) => ({ ...prev, [msg.id]: optimistic }));
      setSelectedMessage(null);
      setSendError(null);

      try {
        const updated = alreadyMine
          ? await client.account.removeMessageReaction({ messageId: msg.id, reactionType })
          : await client.account.addMessageReaction({ messageId: msg.id, reactionType });
        if (updated) {
          setMessageOverrides((prev) => ({ ...prev, [msg.id]: updated }));
        }
        void threadQuery.refetch();
      } catch (err) {
        // Revert optimistic override on failure
        setMessageOverrides((prev) => ({ ...prev, [msg.id]: msg }));
        setSendError(err instanceof Error ? err.message : 'Could not update reaction.');
      }
    },
    [client, threadQuery],
  );

  const handleTogglePinMessage = useCallback(
    async (msg: VGenChatMessage) => {
      const nextPinned = !msg.isPinned;
      const optimistic: VGenChatMessage = {
        ...msg,
        isPinned: nextPinned,
        pinnedAt: nextPinned ? new Date().toISOString() : null,
      };
      setMessageOverrides((prev) => ({ ...prev, [msg.id]: optimistic }));
      setSelectedMessage(null);
      setSendError(null);

      try {
        const updated = await client.account.setMessagePinned({
          messageId: msg.id,
          pinned: nextPinned,
        });
        if (updated) {
          setMessageOverrides((prev) => ({ ...prev, [msg.id]: updated }));
        }
        void threadQuery.refetch();
      } catch (err) {
        setMessageOverrides((prev) => ({ ...prev, [msg.id]: msg }));
        setSendError(err instanceof Error ? err.message : 'Could not update pin state.');
      }
    },
    [client, threadQuery],
  );

  const handleTogglePinConversation = useCallback(async () => {
    if (!channelId) return;
    const nextPinned = !isConvPinned;
    setConvPinOverride(nextPinned);
    setShowChatOptions(false);
    setSendError(null);
    try {
      await client.account.setConversationPinned({
        channelType,
        channelId,
        pinned: nextPinned,
      });
      void queryClient.invalidateQueries({ queryKey: ['vgen', 'account', 'conversations'] });
      void threadQuery.refetch();
      setInfoNotice(nextPinned ? 'Conversation pinned.' : 'Conversation unpinned.');
    } catch (err) {
      setConvPinOverride(!nextPinned);
      setSendError(err instanceof Error ? err.message : 'Could not update conversation pin.');
    }
  }, [channelId, channelType, client, isConvPinned, queryClient, threadQuery]);

  const handleToggleArchiveConversation = useCallback(async () => {
    if (!channelId || modBusy) return;
    const nextArchived = !isConvArchived;
    setModBusy(true);
    setConvArchiveOverride(nextArchived);
    setShowChatOptions(false);
    setSendError(null);
    try {
      await client.account.setConversationArchived({
        channelType,
        channelId,
        archived: nextArchived,
      });
      void queryClient.invalidateQueries({ queryKey: ['vgen', 'account', 'conversations'] });
      void threadQuery.refetch();
      setInfoNotice(
        nextArchived
          ? 'Chat moved to Archived.'
          : 'Chat restored to Active inbox.',
      );
    } catch (err) {
      setConvArchiveOverride(!nextArchived);
      setSendError(err instanceof Error ? err.message : 'Could not update archive status.');
    } finally {
      setModBusy(false);
    }
  }, [channelId, channelType, client, isConvArchived, modBusy, queryClient, threadQuery]);

  const handleConfirmBlock = useCallback(async () => {
    if (!participantId || modBusy) return;
    setModBusy(true);
    setSendError(null);
    const nextBlocked = !isSelfBlocked;
    try {
      await client.account.setUserBlocked({
        targetUserId: participantId,
        blocked: nextBlocked,
      });
      await queryClient.invalidateQueries({
        queryKey: ['vgen', 'account', 'block-status', participantId],
      });
      void queryClient.invalidateQueries({ queryKey: ['vgen', 'account', 'conversations'] });
      setShowBlockModal(false);
      setInfoNotice(
        nextBlocked
          ? `Blocked ${participantHandle ? `@${participantHandle}` : participantName}.`
          : `Unblocked ${participantHandle ? `@${participantHandle}` : participantName}.`,
      );
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Could not update block status.');
    } finally {
      setModBusy(false);
    }
  }, [client, isSelfBlocked, modBusy, participantHandle, participantId, participantName, queryClient]);

  const handleSubmitReport = useCallback(
    async (reason: VGenReportReasonCode, details: string) => {
      if (!participantId || modBusy) return;
      setModBusy(true);
      setReportError(null);
      try {
        await client.account.reportUser({
          targetUserId: participantId,
          reason,
          details,
        });
        setShowReportModal(false);
        setInfoNotice(
          `Report submitted for ${participantHandle ? `@${participantHandle}` : participantName}.`,
        );
      } catch (err) {
        setReportError(err instanceof Error ? err.message : 'Could not submit report.');
      } finally {
        setModBusy(false);
      }
    },
    [client, modBusy, participantHandle, participantId, participantName],
  );

  const handlePickPhotos = async () => {
    setSendError(null);
    setShowEmojiPicker(false);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setSendError('Photo library permission is required to attach photos.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: 6,
        quality: 0.9,
      });
      if (res.canceled || !res.assets?.length) return;
      const added: PendingAttachment[] = res.assets.map((asset, i) => {
        const rawName =
          asset.fileName ??
          asset.uri.split('/').pop()?.split('?')[0] ??
          `photo_${Date.now()}_${i}.jpg`;
        return {
          localId: `${Date.now()}-img-${i}-${Math.random().toString(36).slice(2, 7)}`,
          kind: 'image',
          uri: asset.uri,
          fileName: rawName,
          mimeType: asset.mimeType ?? inferMimeType(rawName, 'image/jpeg'),
          fileSize: asset.fileSize ?? null,
        };
      });
      setPendingAttachments((prev) => [...prev, ...added].slice(0, 8));
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Could not open photo library.');
    }
  };

  const handlePickFiles = async () => {
    setSendError(null);
    setShowEmojiPicker(false);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        multiple: true,
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.length) return;
      const added: PendingAttachment[] = res.assets.map((asset, i) => {
        const fileName = asset.name || `file_${Date.now()}_${i}`;
        const mimeType = asset.mimeType || inferMimeType(fileName, 'application/octet-stream');
        const isImg = mimeType.startsWith('image/');
        return {
          localId: `${Date.now()}-doc-${i}-${Math.random().toString(36).slice(2, 7)}`,
          kind: isImg ? 'image' : 'file',
          uri: asset.uri,
          fileName,
          mimeType,
          fileSize: asset.size ?? null,
        };
      });
      setPendingAttachments((prev) => [...prev, ...added].slice(0, 8));
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Could not open file picker.');
    }
  };

  const removeAttachment = (localId: string) => {
    setPendingAttachments((prev) => prev.filter((a) => a.localId !== localId));
  };

  const toggleEmojiPicker = () => {
    if (!showEmojiPicker) {
      Keyboard.dismiss();
      setShowEmojiPicker(true);
    } else {
      setShowEmojiPicker(false);
    }
  };

  const handleBackspaceEmoji = () => {
    setDraft((prev) => {
      const chars = Array.from(prev);
      chars.pop();
      return chars.join('');
    });
  };

  const canSend =
    !sending && !isChatBlocked && (draft.trim().length > 0 || pendingAttachments.length > 0);

  const handleSend = async () => {
    const text = draft.trim();
    if ((!text && pendingAttachments.length === 0) || sending || !channelId) return;
    setSending(true);
    setSendError(null);
    setShowEmojiPicker(false);

    try {
      const uploaded: VGenOutgoingAttachment[] = [];
      for (let i = 0; i < pendingAttachments.length; i += 1) {
        const item = pendingAttachments[i]!;
        setUploadStatus(
          pendingAttachments.length > 1
            ? `Uploading ${i + 1}/${pendingAttachments.length}...`
            : `Uploading ${item.kind === 'image' ? 'photo' : 'file'}...`,
        );
        const res = await client.account.uploadMessageAttachment({
          channelType,
          channelId,
          kind: item.kind,
          uri: item.uri,
          fileName: item.fileName,
          mimeType: item.mimeType,
          fileSize: item.fileSize,
        });
        uploaded.push(res);
      }

      setUploadStatus(null);
      const sent = await client.account.sendMessage({
        channelType,
        channelId,
        text,
        attachments: uploaded,
        quotedMessageId: replyingTo?.id ?? null,
      });
      setDraft('');
      setPendingAttachments([]);
      setReplyingTo(null);
      setOptimisticMessages((prev) => [...prev, sent]);
      void queryClient.invalidateQueries({ queryKey: ['vgen', 'account', 'conversations'] });
      void threadQuery.refetch();
      setTimeout(() => {
        listRef.current?.scrollToEnd({ animated: true });
      }, 120);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setUploadStatus(null);
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: palette.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 84}
    >
      <Stack.Screen
        options={{
          title: participantName,
          headerRight: () => (
            <View style={styles.headerActions}>
              <Pressable
                hitSlop={8}
                accessibilityLabel={isConvPinned ? 'Unpin conversation' : 'Pin conversation'}
                onPress={() => {
                  void handleTogglePinConversation();
                }}
              >
                <Ionicons
                  name={isConvPinned ? 'pin' : 'pin-outline'}
                  size={20}
                  color={isConvPinned ? palette.accent : palette.text}
                />
              </Pressable>
              {participantHandle && (
                <Pressable
                  hitSlop={8}
                  onPress={() =>
                    router.push({
                      pathname: '/artist/[handle]',
                      params: { handle: participantHandle },
                    })
                  }
                >
                  <Ionicons name="person-circle-outline" size={23} color={palette.text} />
                </Pressable>
              )}
              <Pressable
                hitSlop={8}
                onPress={() => openInVGenBrowser(`${VGEN_HOSTS.web}/messages`)}
              >
                <Ionicons name="open-outline" size={20} color={palette.text} />
              </Pressable>
              <Pressable
                hitSlop={8}
                accessibilityLabel="Chat options"
                onPress={() => setShowChatOptions(true)}
              >
                <Ionicons name="ellipsis-vertical" size={20} color={palette.text} />
              </Pressable>
            </View>
          ),
        }}
      />

      {/* Info Notice Toast */}
      {infoNotice && (
        <View
          style={[
            styles.noticeBanner,
            { backgroundColor: palette.surfaceElevated, borderBottomColor: palette.border },
          ]}
        >
          <Ionicons name="checkmark-circle" size={16} color={palette.accent} />
          <Text style={[styles.noticeBannerText, { color: palette.text }]}>{infoNotice}</Text>
        </View>
      )}

      {/* Archived Chat Banner */}
      {isConvArchived && (
        <View
          style={[
            styles.noticeBanner,
            { backgroundColor: palette.surface, borderBottomColor: palette.border },
          ]}
        >
          <Ionicons name="archive-outline" size={16} color={palette.textMuted} />
          <Text style={[styles.noticeBannerText, { color: palette.textSecondary }]}>
            This chat is archived.
          </Text>
          <Pressable
            disabled={modBusy}
            onPress={() => {
              void handleToggleArchiveConversation();
            }}
            hitSlop={8}
          >
            <Text style={[styles.noticeAction, { color: palette.accent }]}>Unarchive</Text>
          </Pressable>
        </View>
      )}

      {/* Blocked User Banner */}
      {isChatBlocked && (
        <View
          style={[
            styles.noticeBanner,
            { backgroundColor: palette.surfaceElevated, borderBottomColor: palette.border },
          ]}
        >
          <Ionicons name="ban-outline" size={16} color={palette.danger} />
          <Text style={[styles.noticeBannerText, { color: palette.text }]}>
            {isSelfBlocked
              ? `You blocked ${participantHandle ? `@${participantHandle}` : participantName}.`
              : 'You cannot send messages in this conversation.'}
          </Text>
          {isSelfBlocked && (
            <Pressable
              disabled={modBusy}
              onPress={() => setShowBlockModal(true)}
              hitSlop={8}
            >
              <Text style={[styles.noticeAction, { color: palette.accent }]}>Unblock</Text>
            </Pressable>
          )}
        </View>
      )}

      {/* Pinned Messages Banner */}
      {pinnedMessages.length > 0 && (
        <View
          style={[
            styles.pinnedBarWrap,
            { backgroundColor: palette.surface, borderBottomColor: palette.border },
          ]}
        >
          <Pressable
            onPress={() => {
              if (pinnedMessages.length === 1) {
                scrollToMessageId(pinnedMessages[0]!.id);
              } else {
                setPinnedExpanded((v) => !v);
              }
            }}
            style={styles.pinnedHeaderRow}
          >
            <View style={[styles.pinnedAccentBar, { backgroundColor: palette.accent }]} />
            <Ionicons name="pin" size={14} color={palette.accent} />
            <View style={styles.pinnedHeaderMeta}>
              <Text style={[styles.pinnedHeaderTitle, { color: palette.accent }]}>
                {pinnedMessages.length === 1
                  ? 'Pinned Message'
                  : `${pinnedMessages.length} Pinned Messages`}
              </Text>
              <Text numberOfLines={1} style={[styles.pinnedHeaderPreview, { color: palette.textSecondary }]}>
                {pinnedMessages[0]!.isOwn ? 'You: ' : `${pinnedMessages[0]!.senderName}: `}
                {previewForMessage(pinnedMessages[0]!)}
              </Text>
            </View>
            {pinnedMessages.length > 1 ? (
              <Ionicons
                name={pinnedExpanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={palette.textMuted}
              />
            ) : (
              <Pressable
                hitSlop={8}
                onPress={() => {
                  void handleTogglePinMessage(pinnedMessages[0]!);
                }}
              >
                <Ionicons name="close-circle-outline" size={18} color={palette.textMuted} />
              </Pressable>
            )}
          </Pressable>

          {pinnedExpanded && pinnedMessages.length > 1 && (
            <View style={[styles.pinnedList, { borderTopColor: palette.border }]}>
              {pinnedMessages.map((pm) => (
                <View key={`pin-${pm.id}`} style={styles.pinnedListRow}>
                  <Pressable
                    style={styles.pinnedListMain}
                    onPress={() => {
                      setPinnedExpanded(false);
                      scrollToMessageId(pm.id);
                    }}
                  >
                    <Text numberOfLines={1} style={[styles.pinnedListSender, { color: palette.text }]}>
                      {pm.isOwn ? 'You' : pm.senderName}
                    </Text>
                    <Text
                      numberOfLines={2}
                      style={[styles.pinnedListText, { color: palette.textSecondary }]}
                    >
                      {previewForMessage(pm)}
                    </Text>
                  </Pressable>
                  <Pressable
                    hitSlop={8}
                    onPress={() => {
                      void handleTogglePinMessage(pm);
                    }}
                  >
                    <Text style={[styles.unpinText, { color: palette.textMuted }]}>Unpin</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      {threadQuery.isLoading && messages.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator color={palette.accent} size="large" />
        </View>
      ) : threadQuery.isError && messages.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="cloud-offline-outline" size={38} color={palette.textMuted} />
          <Text style={[styles.errorTitle, { color: palette.text }]}>
            Could not load conversation
          </Text>
          <Pressable
            onPress={() => {
              void threadQuery.refetch();
            }}
            style={[styles.retryBtn, { backgroundColor: palette.accent }]}
          >
            <Text style={[styles.retryBtnText, { color: palette.accentText }]}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          keyboardDismissMode="interactive"
          onScrollToIndexFailed={() => {
            listRef.current?.scrollToOffset({ offset: 0, animated: true });
          }}
          onContentSizeChange={() => {
            if (olderMessages.length === 0 && messages.length > 0 && !selectedMessage) {
              listRef.current?.scrollToEnd({ animated: false });
            }
          }}
          refreshControl={
            <RefreshControl
              refreshing={threadQuery.isRefetching}
              onRefresh={() => {
                void threadQuery.refetch();
              }}
              tintColor={palette.accent}
            />
          }
          ListHeaderComponent={
            canLoadOlder ? (
              <Pressable
                onPress={() => {
                  void handleLoadOlder();
                }}
                disabled={loadingOlder}
                style={[
                  styles.loadOlderBtn,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                {loadingOlder ? (
                  <ActivityIndicator size="small" color={palette.accent} />
                ) : (
                  <Text style={[styles.loadOlderText, { color: palette.accent }]}>
                    Load older messages
                  </Text>
                )}
              </Pressable>
            ) : undefined
          }
          renderItem={({ item }) => {
            const timeLabel = formatBubbleTime(item.createdAt);

            if (item.type === 'system') {
              return (
                <View style={styles.systemRow}>
                  <View
                    style={[
                      styles.systemPill,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.systemText, { color: palette.textMuted }]}>
                      {item.text}
                    </Text>
                  </View>
                </View>
              );
            }

            const isRegular = item.type === 'regular';

            return (
              <View style={[styles.msgBlock, item.isOwn ? styles.msgBlockOwn : styles.msgBlockOther]}>
                <View style={[styles.msgRow, item.isOwn ? styles.msgRowOwn : styles.msgRowOther]}>
                  {!item.isOwn && (
                    <Pressable
                      onPress={() => {
                        const handle = item.senderHandle ?? participantHandle;
                        if (handle) {
                          router.push({ pathname: '/artist/[handle]', params: { handle } });
                        }
                      }}
                    >
                      {item.senderAvatarUrl || participantAvatar ? (
                        <Image
                          source={{ uri: item.senderAvatarUrl ?? participantAvatar ?? undefined }}
                          style={styles.msgAvatar}
                          contentFit="cover"
                        />
                      ) : (
                        <View
                          style={[
                            styles.msgAvatar,
                            { backgroundColor: palette.surfaceElevated },
                          ]}
                        />
                      )}
                    </Pressable>
                  )}

                  <Pressable
                    onLongPress={() => {
                      if (isRegular) setSelectedMessage(item);
                    }}
                    delayLongPress={260}
                    style={({ pressed }) => [
                      styles.bubble,
                      item.isOwn
                        ? {
                            backgroundColor: palette.accent,
                            borderColor: palette.accent,
                            borderBottomRightRadius: 4,
                          }
                        : {
                            backgroundColor: palette.surface,
                            borderColor: item.isPinned ? palette.accent : palette.border,
                            borderBottomLeftRadius: 4,
                          },
                      pressed && isRegular && { opacity: 0.9 },
                    ]}
                  >
                    {item.isPinned && (
                      <View style={styles.bubblePinRow}>
                        <Ionicons
                          name="pin"
                          size={11}
                          color={item.isOwn ? 'rgba(17, 24, 39, 0.72)' : palette.accent}
                        />
                        <Text
                          style={[
                            styles.bubblePinText,
                            { color: item.isOwn ? 'rgba(17, 24, 39, 0.72)' : palette.accent },
                          ]}
                        >
                          Pinned
                        </Text>
                      </View>
                    )}

                    {/* Quoted Reply Preview inside bubble */}
                    {item.quotedMessage && (
                      <Pressable
                        onPress={() => scrollToMessageId(item.quotedMessage!.id)}
                        style={[
                          styles.quoteBox,
                          {
                            backgroundColor: item.isOwn
                              ? 'rgba(15, 23, 42, 0.12)'
                              : palette.surfaceElevated,
                            borderLeftColor: item.isOwn ? '#111827' : palette.accent,
                          },
                        ]}
                      >
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.quoteSender,
                            { color: item.isOwn ? '#111827' : palette.accent },
                          ]}
                        >
                          {item.quotedMessage.isOwn ? 'You' : item.quotedMessage.senderName}
                        </Text>
                        <Text
                          numberOfLines={2}
                          style={[
                            styles.quoteText,
                            {
                              color: item.isOwn
                                ? 'rgba(17, 24, 39, 0.8)'
                                : palette.textSecondary,
                            },
                          ]}
                        >
                          {item.quotedMessage.text ||
                            item.quotedMessage.attachmentSummary ||
                            'Message'}
                        </Text>
                      </Pressable>
                    )}

                    {item.attachments.map((att, idx) => {
                      const imgUri = att.imageUrl ?? att.thumbUrl;
                      if (imgUri) {
                        return (
                          <Pressable
                            key={`${item.id}-att-${idx}`}
                            onPress={() => openInVGenBrowser(att.assetUrl ?? imgUri)}
                            style={styles.attImageWrap}
                          >
                            <Image
                              source={{ uri: imgUri }}
                              style={styles.attImage}
                              contentFit="cover"
                              autoplay
                              transition={150}
                            />
                          </Pressable>
                        );
                      }
                      if (att.assetUrl || att.title) {
                        return (
                          <Pressable
                            key={`${item.id}-att-${idx}`}
                            onPress={() => {
                              if (att.assetUrl) openInVGenBrowser(att.assetUrl);
                            }}
                            style={[
                              styles.attFileChip,
                              {
                                backgroundColor: item.isOwn
                                  ? 'rgba(15, 23, 42, 0.14)'
                                  : palette.surfaceElevated,
                              },
                            ]}
                          >
                            <Ionicons
                              name="document-attach-outline"
                              size={15}
                              color={item.isOwn ? palette.accentText : palette.accent}
                            />
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.attFileText,
                                { color: item.isOwn ? palette.accentText : palette.text },
                              ]}
                            >
                              {att.title ?? 'Open attachment'}
                            </Text>
                          </Pressable>
                        );
                      }
                      return null;
                    })}

                    {item.text.length > 0 && (
                      <Text
                        style={[
                          styles.bubbleText,
                          {
                            color: item.isOwn ? palette.accentText : palette.text,
                            fontStyle: item.type === 'deleted' ? 'italic' : 'normal',
                          },
                        ]}
                      >
                        {item.text}
                      </Text>
                    )}

                    <View style={styles.bubbleFooterRow}>
                      {timeLabel && (
                        <Text
                          style={[
                            styles.bubbleTime,
                            {
                              color: item.isOwn ? 'rgba(17, 24, 39, 0.68)' : palette.textMuted,
                            },
                          ]}
                        >
                          {timeLabel}
                        </Text>
                      )}
                      {isRegular && (
                        <Pressable
                          hitSlop={8}
                          onPress={() => setSelectedMessage(item)}
                          accessibilityLabel="Message actions"
                        >
                          <Ionicons
                            name="ellipsis-horizontal"
                            size={14}
                            color={item.isOwn ? 'rgba(17, 24, 39, 0.62)' : palette.textMuted}
                          />
                        </Pressable>
                      )}
                    </View>
                  </Pressable>
                </View>

                {/* Per-message Reaction Pills */}
                {item.reactions.length > 0 && (
                  <View
                    style={[
                      styles.reactionsRow,
                      item.isOwn ? styles.reactionsOwn : styles.reactionsOther,
                    ]}
                  >
                    {item.reactions.map((r) => (
                      <Pressable
                        key={`${item.id}-react-${r.type}`}
                        onPress={() => {
                          void handleToggleReaction(item, r.type);
                        }}
                        style={[
                          styles.reactionPill,
                          {
                            backgroundColor: r.isOwn ? palette.surfaceElevated : palette.surface,
                            borderColor: r.isOwn ? palette.accent : palette.border,
                          },
                        ]}
                      >
                        <Text style={styles.reactionEmoji}>{r.emoji}</Text>
                        <Text
                          style={[
                            styles.reactionCount,
                            { color: r.isOwn ? palette.accent : palette.textSecondary },
                          ]}
                        >
                          {r.count}
                        </Text>
                      </Pressable>
                    ))}
                    {isRegular && (
                      <Pressable
                        onPress={() => setSelectedMessage(item)}
                        style={[
                          styles.reactionAddPill,
                          { backgroundColor: palette.surface, borderColor: palette.border },
                        ]}
                      >
                        <Ionicons name="add" size={13} color={palette.textMuted} />
                      </Pressable>
                    )}
                  </View>
                )}
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Text style={[styles.emptyText, { color: palette.textMuted }]}>
                No messages in this conversation yet. Say hi!
              </Text>
            </View>
          }
        />
      )}

      {sendError && (
        <View
          style={[
            styles.statusBanner,
            { backgroundColor: palette.surfaceElevated, borderTopColor: palette.border },
          ]}
        >
          <Ionicons name="alert-circle-outline" size={16} color={palette.danger} />
          <Text style={[styles.statusBannerText, { color: palette.danger }]}>{sendError}</Text>
          <Pressable onPress={() => setSendError(null)} hitSlop={8}>
            <Ionicons name="close" size={16} color={palette.textMuted} />
          </Pressable>
        </View>
      )}

      {uploadStatus && (
        <View
          style={[
            styles.statusBanner,
            { backgroundColor: palette.surface, borderTopColor: palette.border },
          ]}
        >
          <ActivityIndicator size="small" color={palette.accent} />
          <Text style={[styles.statusBannerText, { color: palette.textSecondary }]}>
            {uploadStatus}
          </Text>
        </View>
      )}

      {/* Replying-to Quote Banner above composer */}
      {replyingTo && (
        <View
          style={[
            styles.replyBanner,
            { backgroundColor: palette.surface, borderTopColor: palette.border },
          ]}
        >
          <View style={[styles.replyBar, { backgroundColor: palette.accent }]} />
          <View style={styles.replyMeta}>
            <Text style={[styles.replyTitle, { color: palette.accent }]}>
              Replying to {replyingTo.isOwn ? 'yourself' : replyingTo.senderName}
            </Text>
            <Text numberOfLines={1} style={[styles.replyPreview, { color: palette.textSecondary }]}>
              {previewForMessage(replyingTo)}
            </Text>
          </View>
          <Pressable onPress={() => setReplyingTo(null)} hitSlop={8}>
            <Ionicons name="close-circle" size={20} color={palette.textMuted} />
          </Pressable>
        </View>
      )}

      {/* Staged Photos & Files Preview Strip */}
      {pendingAttachments.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={[
            styles.pendingBar,
            { backgroundColor: palette.tabBarBg, borderTopColor: palette.border },
          ]}
          contentContainerStyle={styles.pendingBarContent}
        >
          {pendingAttachments.map((att) => (
            <View key={att.localId} style={styles.pendingItemWrap}>
              {att.kind === 'image' ? (
                <Image
                  source={{ uri: att.uri }}
                  style={[styles.pendingThumb, { borderColor: palette.border }]}
                  contentFit="cover"
                />
              ) : (
                <View
                  style={[
                    styles.pendingFileCard,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <Ionicons name="document-outline" size={18} color={palette.accent} />
                  <View style={styles.pendingFileMeta}>
                    <Text
                      numberOfLines={1}
                      style={[styles.pendingFileName, { color: palette.text }]}
                    >
                      {att.fileName}
                    </Text>
                    {formatFileSize(att.fileSize) && (
                      <Text style={[styles.pendingFileSize, { color: palette.textMuted }]}>
                        {formatFileSize(att.fileSize)}
                      </Text>
                    )}
                  </View>
                </View>
              )}
              <Pressable
                onPress={() => removeAttachment(att.localId)}
                hitSlop={6}
                style={[styles.removeBadge, { backgroundColor: palette.danger }]}
              >
                <Ionicons name="close" size={12} color="#FFFFFF" />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      )}

      {/* Native Message Composer with Photos, Files & Emojis */}
      <View
        style={[
          styles.composer,
          {
            backgroundColor: palette.tabBarBg,
            borderTopColor: palette.border,
            paddingBottom: showEmojiPicker ? SPACING.sm : Math.max(insets.bottom, 10),
          },
        ]}
      >
        <Pressable
          onPress={() => {
            void handlePickPhotos();
          }}
          disabled={sending}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Attach photo"
          style={({ pressed }) => [
            styles.toolBtn,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <Ionicons name="image-outline" size={20} color={palette.textSecondary} />
        </Pressable>

        <Pressable
          onPress={() => {
            void handlePickFiles();
          }}
          disabled={sending}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Attach file"
          style={({ pressed }) => [
            styles.toolBtn,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <Ionicons name="attach" size={20} color={palette.textSecondary} />
        </Pressable>

        <Pressable
          onPress={toggleEmojiPicker}
          disabled={sending}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Emoji picker"
          style={({ pressed }) => [
            styles.toolBtn,
            {
              backgroundColor: showEmojiPicker ? palette.accent : palette.surface,
              borderColor: showEmojiPicker ? palette.accent : palette.border,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <Ionicons
            name={showEmojiPicker ? 'happy' : 'happy-outline'}
            size={20}
            color={showEmojiPicker ? palette.accentText : palette.textSecondary}
          />
        </Pressable>

        <TextInput
          ref={inputRef}
          value={draft}
          onChangeText={setDraft}
          onFocus={() => setShowEmojiPicker(false)}
          placeholder={
            isChatBlocked
              ? 'Messaging unavailable'
              : replyingTo
                ? 'Write a reply...'
                : 'Message...'
          }
          editable={!isChatBlocked}
          placeholderTextColor={palette.textMuted}
          multiline
          maxLength={4000}
          style={[
            styles.input,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
              color: palette.text,
            },
          ]}
        />

        <Pressable
          onPress={() => {
            void handleSend();
          }}
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel="Send message"
          style={({ pressed }) => [
            styles.sendBtn,
            {
              backgroundColor: canSend ? palette.accent : palette.surfaceElevated,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          {sending ? (
            <ActivityIndicator size="small" color={palette.accentText} />
          ) : (
            <Ionicons
              name="send"
              size={18}
              color={canSend ? palette.accentText : palette.textMuted}
            />
          )}
        </Pressable>
      </View>

      {showEmojiPicker && (
        <View style={{ paddingBottom: Math.max(insets.bottom, 6), backgroundColor: palette.surface }}>
          <EmojiPickerTray
            onSelect={(emoji) => setDraft((prev) => `${prev}${emoji}`)}
            onBackspace={handleBackspaceEmoji}
            onClose={() => setShowEmojiPicker(false)}
          />
        </View>
      )}

      {/* Per-Message Action Sheet: Quick Emoji Reactions + Reply + Pin/Unpin */}
      <Modal
        visible={Boolean(selectedMessage)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedMessage(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={[StyleSheet.absoluteFill, { backgroundColor: palette.overlay }]}
            onPress={() => setSelectedMessage(null)}
          />
          <View
            style={[
              styles.actionSheet,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
                marginBottom: Math.max(insets.bottom, 10),
              },
            ]}
          >
            {selectedMessage && (
              <>
                <Text
                  numberOfLines={2}
                  style={[styles.sheetPreview, { color: palette.textMuted }]}
                >
                  {selectedMessage.isOwn ? 'You: ' : `${selectedMessage.senderName}: `}
                  {previewForMessage(selectedMessage)}
                </Text>

                {/* Quick Reactions Row */}
                <View style={styles.quickReactionsRow}>
                  {QUICK_REACTION_OPTIONS.map((opt) => {
                    const active = selectedMessage.reactions.some(
                      (r) => r.type === opt.type && r.isOwn,
                    );
                    return (
                      <Pressable
                        key={opt.type}
                        onPress={() => {
                          void handleToggleReaction(selectedMessage, opt.type);
                        }}
                        style={({ pressed }) => [
                          styles.quickReactBtn,
                          {
                            backgroundColor: active
                              ? palette.surfaceElevated
                              : palette.bg,
                            borderColor: active ? palette.accent : palette.border,
                            opacity: pressed ? 0.8 : 1,
                          },
                        ]}
                      >
                        <Text style={styles.quickReactEmoji}>{opt.emoji}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={[styles.sheetDivider, { backgroundColor: palette.border }]} />

                <Pressable
                  onPress={() => {
                    const target = selectedMessage;
                    setSelectedMessage(null);
                    setReplyingTo(target);
                    setShowEmojiPicker(false);
                    setTimeout(() => inputRef.current?.focus(), 120);
                  }}
                  style={({ pressed }) => [
                    styles.sheetActionRow,
                    pressed && { backgroundColor: palette.surfaceElevated },
                  ]}
                >
                  <Ionicons name="arrow-undo-outline" size={20} color={palette.accent} />
                  <Text style={[styles.sheetActionText, { color: palette.text }]}>
                    Reply to message
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    void handleTogglePinMessage(selectedMessage);
                  }}
                  style={({ pressed }) => [
                    styles.sheetActionRow,
                    pressed && { backgroundColor: palette.surfaceElevated },
                  ]}
                >
                  <Ionicons
                    name={selectedMessage.isPinned ? 'pin' : 'pin-outline'}
                    size={20}
                    color={palette.accent}
                  />
                  <Text style={[styles.sheetActionText, { color: palette.text }]}>
                    {selectedMessage.isPinned ? 'Unpin message' : 'Pin message'}
                  </Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      </Modal>
      <ChatOptionsModal
        visible={showChatOptions}
        participantName={participantName}
        participantHandle={participantHandle}
        isPinned={isConvPinned}
        isArchived={isConvArchived}
        isBlocked={isSelfBlocked}
        canBlockOrReport={Boolean(participantId)}
        busy={modBusy}
        onClose={() => setShowChatOptions(false)}
        onViewProfile={
          participantHandle
            ? () => {
                setShowChatOptions(false);
                router.push({ pathname: '/artist/[handle]', params: { handle: participantHandle } });
              }
            : undefined
        }
        onTogglePin={() => {
          void handleTogglePinConversation();
        }}
        onToggleArchive={() => {
          void handleToggleArchiveConversation();
        }}
        onPressBlock={() => {
          setShowChatOptions(false);
          setShowBlockModal(true);
        }}
        onPressReport={() => {
          setShowChatOptions(false);
          setReportError(null);
          setShowReportModal(true);
        }}
      />

      <ConfirmBlockModal
        visible={showBlockModal}
        participantName={participantName}
        participantHandle={participantHandle}
        isCurrentlyBlocked={isSelfBlocked}
        submitting={modBusy}
        onCancel={() => setShowBlockModal(false)}
        onConfirm={() => {
          void handleConfirmBlock();
        }}
      />

      <ReportUserModal
        visible={showReportModal}
        participantName={participantName}
        participantHandle={participantHandle}
        submitting={modBusy}
        error={reportError}
        onCancel={() => {
          setShowReportModal(false);
          setReportError(null);
        }}
        onSubmit={(reason, details) => {
          void handleSubmitReport(reason, details);
        }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: 9,
    borderBottomWidth: 1,
  },
  noticeBannerText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  noticeAction: {
    fontSize: 12,
    fontWeight: '800',
  },
  pinnedBarWrap: {
    borderBottomWidth: 1,
  },
  pinnedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: 9,
  },
  pinnedAccentBar: {
    width: 3,
    height: 28,
    borderRadius: 2,
  },
  pinnedHeaderMeta: {
    flex: 1,
    gap: 1,
  },
  pinnedHeaderTitle: {
    fontSize: 11,
    fontWeight: '800',
  },
  pinnedHeaderPreview: {
    fontSize: 12,
  },
  pinnedList: {
    borderTopWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    gap: 8,
  },
  pinnedListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  pinnedListMain: {
    flex: 1,
    gap: 2,
  },
  pinnedListSender: {
    fontSize: 12,
    fontWeight: '700',
  },
  pinnedListText: {
    fontSize: 12,
    lineHeight: 16,
  },
  unpinText: {
    fontSize: 11,
    fontWeight: '700',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  errorTitle: { fontSize: 16, fontWeight: '800' },
  retryBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
  },
  retryBtnText: { fontSize: 13, fontWeight: '800' },
  listContent: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.lg,
    gap: SPACING.sm,
  },
  loadOlderBtn: {
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    marginBottom: SPACING.sm,
  },
  loadOlderText: { fontSize: 12, fontWeight: '700' },
  systemRow: {
    alignItems: 'center',
    marginVertical: 4,
  },
  systemPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  systemText: { fontSize: 11, textAlign: 'center' },
  msgBlock: {
    gap: 4,
    marginVertical: 2,
  },
  msgBlockOwn: {
    alignItems: 'flex-end',
  },
  msgBlockOther: {
    alignItems: 'flex-start',
  },
  msgRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  msgRowOwn: {
    justifyContent: 'flex-end',
  },
  msgRowOther: {
    justifyContent: 'flex-start',
  },
  msgAvatar: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.pill,
  },
  bubble: {
    maxWidth: '78%',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    gap: 6,
  },
  bubblePinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  bubblePinText: {
    fontSize: 10,
    fontWeight: '800',
  },
  quoteBox: {
    borderLeftWidth: 3,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 9,
    paddingVertical: 6,
    gap: 2,
  },
  quoteSender: {
    fontSize: 11,
    fontWeight: '800',
  },
  quoteText: {
    fontSize: 12,
    lineHeight: 16,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 20,
  },
  bubbleFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  bubbleTime: {
    fontSize: 10,
    fontWeight: '600',
  },
  reactionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
    marginTop: 1,
  },
  reactionsOwn: {
    justifyContent: 'flex-end',
  },
  reactionsOther: {
    paddingLeft: 38,
    justifyContent: 'flex-start',
  },
  reactionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  reactionEmoji: {
    fontSize: 13,
  },
  reactionCount: {
    fontSize: 11,
    fontWeight: '700',
  },
  reactionAddPill: {
    width: 24,
    height: 24,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attImageWrap: {
    borderRadius: RADIUS.md,
    overflow: 'hidden',
  },
  attImage: {
    width: 210,
    height: 160,
    borderRadius: RADIUS.md,
  },
  attFileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
  },
  attFileText: {
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
  },
  emptyWrap: {
    paddingTop: 48,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  statusBannerText: {
    fontSize: 12,
    flex: 1,
  },
  replyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  replyBar: {
    width: 3,
    height: 30,
    borderRadius: 2,
  },
  replyMeta: {
    flex: 1,
    gap: 1,
  },
  replyTitle: {
    fontSize: 11,
    fontWeight: '800',
  },
  replyPreview: {
    fontSize: 12,
  },
  pendingBar: {
    flexGrow: 0,
    borderTopWidth: 1,
  },
  pendingBarContent: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: SPACING.sm,
    alignItems: 'center',
  },
  pendingItemWrap: {
    position: 'relative',
    paddingTop: 4,
    paddingRight: 4,
  },
  pendingThumb: {
    width: 62,
    height: 62,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  pendingFileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: 180,
    height: 54,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  pendingFileMeta: {
    flexShrink: 1,
    gap: 2,
  },
  pendingFileName: {
    fontSize: 12,
    fontWeight: '700',
  },
  pendingFileSize: {
    fontSize: 10,
  },
  removeBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 19,
    height: 19,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    paddingHorizontal: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
  },
  toolBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 120,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    fontSize: 14,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 1,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: SPACING.md,
  },
  actionSheet: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  sheetPreview: {
    fontSize: 12,
    lineHeight: 17,
    paddingHorizontal: 4,
  },
  quickReactionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
    paddingVertical: 2,
  },
  quickReactBtn: {
    flex: 1,
    height: 42,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickReactEmoji: {
    fontSize: 20,
  },
  sheetDivider: {
    height: 1,
    marginVertical: 2,
  },
  sheetActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
  },
  sheetActionText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
