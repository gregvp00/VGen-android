import { VGEN_HOSTS, VGEN_STREAM_PUBLIC_KEY } from '../config/hosts';
import { buildUrl } from '../config/routes';
import { isVGenError, VGenError } from '../core/errors';
import type { AbortSignalLike, ResilientTransport } from '../core/transport';
import { resolveVGenMediaUrl } from '../mappers/media';

const STREAM_CLIENT_HEADER = 'stream-chat-javascript-client-browser-8.0.0';

export interface ReactionOption {
  readonly type: string;
  readonly emoji: string;
  readonly label: string;
}

export const QUICK_REACTION_OPTIONS: readonly ReactionOption[] = [
  { type: 'love', emoji: '❤️', label: 'Love' },
  { type: 'like', emoji: '👍', label: 'Like' },
  { type: 'haha', emoji: '😂', label: 'Haha' },
  { type: 'wow', emoji: '😮', label: 'Wow' },
  { type: 'sad', emoji: '😢', label: 'Sad' },
  { type: 'sparkles', emoji: '✨', label: 'Sparkles' },
  { type: 'fire', emoji: '🔥', label: 'Fire' },
  { type: 'pray', emoji: '🙏', label: 'Thanks' },
];

export type VGenReportReasonCode =
  | 'HARASSMENT'
  | 'SCAMS'
  | 'FRAUD'
  | 'IMPERSONATION'
  | 'TRACING'
  | 'UNETHICAL_USE'
  | 'INCITES_VIOLENCE'
  | 'OTHER';

export interface VGenReportReasonOption {
  readonly code: VGenReportReasonCode;
  readonly label: string;
}

export const VGEN_REPORT_REASONS: readonly VGenReportReasonOption[] = [
  { code: 'HARASSMENT', label: 'Harassment or bullying' },
  { code: 'SCAMS', label: 'Scam or suspicious activity' },
  { code: 'FRAUD', label: 'Fraud or payment abuse' },
  { code: 'IMPERSONATION', label: 'Impersonation' },
  { code: 'TRACING', label: 'Tracing or stolen artwork' },
  { code: 'UNETHICAL_USE', label: 'Unethical / AI misuse' },
  { code: 'INCITES_VIOLENCE', label: 'Hate speech or violence' },
  { code: 'OTHER', label: 'Other' },
];

export interface VGenUserBlockStatus {
  readonly isSelfBlocked: boolean;
  readonly isOtherBlocked: boolean;
}

export type ConversationListMode = 'active' | 'archived' | 'all';

const REACTION_TYPE_TO_EMOJI: Record<string, string> = {
  love: '❤️',
  heart: '❤️',
  red_heart: '❤️',
  like: '👍',
  '+1': '👍',
  thumbsup: '👍',
  thumbs_up: '👍',
  dislike: '👎',
  '-1': '👎',
  thumbsdown: '👎',
  haha: '😂',
  joy: '😂',
  laughing: '😆',
  rofl: '🤣',
  wow: '😮',
  open_mouth: '😮',
  astonished: '😲',
  sad: '😢',
  cry: '😢',
  sob: '😭',
  angry: '😠',
  rage: '😡',
  sparkles: '✨',
  fire: '🔥',
  pray: '🙏',
  tada: '🎉',
  eyes: '👀',
  clap: '👏',
  heart_eyes: '😍',
  smiling_face_with_3_hearts: '🥰',
  pleading_face: '🥺',
  star: '⭐',
  '100': '💯',
  ok_hand: '👌',
  thinking: '🤔',
  purple_heart: '💜',
  sparkling_heart: '💖',
  art: '🎨',
  cherry_blossom: '🌸',
};

export function resolveReactionEmoji(type: string, explicitEmoji?: string | null): string {
  if (explicitEmoji && explicitEmoji.trim().length > 0) return explicitEmoji.trim();
  const normalized = type.trim().toLowerCase().replace(/^:|:$/g, '');
  if (REACTION_TYPE_TO_EMOJI[normalized]) return REACTION_TYPE_TO_EMOJI[normalized]!;
  // If Stream stored a literal Unicode emoji directly as `type`, render it as-is.
  if (/[^\x00-\x7F]/.test(type)) return type;
  return '👍';
}

export interface VGenChatAttachment {
  readonly type: string;
  readonly title: string | null;
  readonly imageUrl: string | null;
  readonly thumbUrl: string | null;
  readonly assetUrl: string | null;
  readonly fallback: string | null;
}

export interface VGenOutgoingAttachment {
  readonly kind: 'image' | 'file';
  readonly url: string;
  readonly fileName: string;
  readonly mimeType?: string | null;
  readonly fileSize?: number | null;
}

export type VGenUploadedAttachment = VGenOutgoingAttachment;

export interface VGenMessageReaction {
  readonly type: string;
  readonly emoji: string;
  readonly count: number;
  readonly isOwn: boolean;
}

export interface VGenQuotedMessage {
  readonly id: string;
  readonly text: string;
  readonly senderName: string;
  readonly senderHandle: string | null;
  readonly isOwn: boolean;
  readonly hasImageAttachment: boolean;
  readonly attachmentSummary: string | null;
}

export interface VGenChatMessage {
  readonly id: string;
  readonly type: 'regular' | 'system' | 'deleted';
  readonly text: string;
  readonly createdAt: string | null;
  readonly senderId: string;
  readonly senderName: string;
  readonly senderHandle: string | null;
  readonly senderAvatarUrl: string | null;
  readonly isOwn: boolean;
  readonly isPinned: boolean;
  readonly pinnedAt: string | null;
  readonly reactions: readonly VGenMessageReaction[];
  readonly quotedMessageId: string | null;
  readonly quotedMessage: VGenQuotedMessage | null;
  readonly attachments: readonly VGenChatAttachment[];
}

export interface VGenConversationSummary {
  readonly id: string;
  readonly cid: string;
  readonly channelType: string;
  readonly channelId: string;
  readonly participantId: string | null;
  readonly participantName: string;
  readonly participantHandle: string | null;
  readonly participantAvatarUrl: string | null;
  readonly participantOnline: boolean;
  readonly lastMessagePreview: string;
  readonly lastMessageSenderName: string | null;
  readonly lastMessageIsOwn: boolean;
  readonly updatedAt: string | null;
  readonly unreadCount: number;
  readonly isPinned: boolean;
  readonly isArchived: boolean;
  readonly canonicalUrl: string;
}

export interface VGenConversationThread {
  readonly conversation: VGenConversationSummary;
  readonly messages: readonly VGenChatMessage[];
  readonly pinnedMessages: readonly VGenChatMessage[];
  readonly hasMore: boolean;
  readonly oldestMessageId: string | null;
}

export interface StreamAuthState {
  readonly userId: string;
  readonly token: string;
  readonly expiresAtSec: number | null;
}

export class StreamSessionCache {
  private current: StreamAuthState | null = null;
  private inflight: Promise<StreamAuthState> | null = null;

  clear(): void {
    this.current = null;
  }

  async getValidAuth(
    transport: ResilientTransport,
    options?: { forceRefresh?: boolean; signal?: AbortSignalLike },
  ): Promise<StreamAuthState> {
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      !options?.forceRefresh &&
      this.current &&
      (this.current.expiresAtSec === null || this.current.expiresAtSec > nowSec + 60)
    ) {
      return this.current;
    }

    if (this.inflight && !options?.forceRefresh) {
      return this.inflight;
    }

    const promise = (async () => {
      const url = buildUrl(VGEN_HOSTS.api, '/user/session', { withToken: true });
      const raw = await transport.requestJson<unknown>(url, { signal: options?.signal });
      const rec = asRecord(raw);
      const userObj = asRecord(rec?.user) ?? rec;
      const userId =
        asString(rec?.userID) ??
        asString(userObj?.userID) ??
        asString(userObj?.id) ??
        asString(userObj?._id);

      const st = rec?.streamToken;
      let token: string | null = null;
      let expiresAtSec: number | null = null;
      if (typeof st === 'string' && st.trim().length > 0) {
        token = st.trim();
      } else {
        const stRec = asRecord(st);
        token = asString(stRec?.secret) ?? asString(stRec?.token);
        expiresAtSec = asNumber(stRec?.expires);
      }

      if (!userId || !token) {
        throw new VGenError({
          code: 'AUTH_REQUIRED',
          message: 'Sign in on VGen to access Direct Messages.',
          status: 401,
          url,
          canonicalUrl: `${VGEN_HOSTS.web}/messages`,
        });
      }

      const auth: StreamAuthState = { userId, token, expiresAtSec };
      this.current = auth;
      return auth;
    })();

    this.inflight = promise;
    try {
      return await promise;
    } finally {
      if (this.inflight === promise) {
        this.inflight = null;
      }
    }
  }
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val !== null && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function asString(val: unknown): string | null {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
}

function asNumber(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function streamHeaders(token: string, jsonBody = false): Record<string, string> {
  return {
    Authorization: token,
    'stream-auth-type': 'jwt',
    'X-Stream-Client': STREAM_CLIENT_HEADER,
    ...(jsonBody ? { 'Content-Type': 'application/json' } : {}),
  };
}

function mapAttachment(raw: unknown): VGenChatAttachment | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const imageUrl = resolveVGenMediaUrl(asString(rec.image_url));
  const thumbUrl = resolveVGenMediaUrl(asString(rec.thumb_url));
  const assetUrl = resolveVGenMediaUrl(asString(rec.asset_url) ?? asString(rec.og_scrape_url));
  const title = asString(rec.title) ?? asString(rec.fallback);
  if (!imageUrl && !thumbUrl && !assetUrl && !title) return null;
  return {
    type: asString(rec.type) ?? 'attachment',
    title,
    imageUrl,
    thumbUrl,
    assetUrl,
    fallback: asString(rec.fallback),
  };
}

function mapReactions(rec: Record<string, unknown>, currentUserId: string): VGenMessageReaction[] {
  const countsObj = asRecord(rec.reaction_counts) ?? {};
  const groupsObj = asRecord(rec.reaction_groups) ?? {};
  const ownArr = Array.isArray(rec.own_reactions) ? rec.own_reactions : [];
  const latestArr = Array.isArray(rec.latest_reactions) ? rec.latest_reactions : [];

  const ownTypes = new Set<string>();
  const explicitEmojiMap = new Map<string, string>();

  for (const r of [...latestArr, ...ownArr]) {
    const rRec = asRecord(r);
    const type = asString(rRec?.type);
    if (!type) continue;
    const explicit = asString(rRec?.emoji) ?? asString(rRec?.native);
    if (explicit && !explicitEmojiMap.has(type)) {
      explicitEmojiMap.set(type, explicit);
    }
    const rUser = asRecord(rRec?.user);
    const uid = asString(rRec?.user_id) ?? asString(rUser?.id);
    if (uid === currentUserId) {
      ownTypes.add(type);
    }
  }
  for (const r of ownArr) {
    const type = asString(asRecord(r)?.type);
    if (type) ownTypes.add(type);
  }

  const countMap = new Map<string, number>();
  for (const [type, val] of Object.entries(countsObj)) {
    const n = asNumber(val);
    if (n && n > 0) countMap.set(type, n);
  }
  for (const [type, val] of Object.entries(groupsObj)) {
    const n = asNumber(asRecord(val)?.count);
    if (n && n > 0 && !countMap.has(type)) countMap.set(type, n);
  }
  // Fallback if only latest_reactions / own_reactions were present
  if (countMap.size === 0 && (latestArr.length > 0 || ownArr.length > 0)) {
    const seenIds = new Set<string>();
    for (const r of [...latestArr, ...ownArr]) {
      const rRec = asRecord(r);
      const type = asString(rRec?.type);
      if (!type) continue;
      const uid = asString(rRec?.user_id) ?? asString(asRecord(rRec?.user)?.id) ?? 'anon';
      const dedupeKey = `${type}:${uid}`;
      if (seenIds.has(dedupeKey)) continue;
      seenIds.add(dedupeKey);
      countMap.set(type, (countMap.get(type) ?? 0) + 1);
    }
  }

  const out: VGenMessageReaction[] = [];
  for (const [type, count] of countMap.entries()) {
    if (count <= 0) continue;
    out.push({
      type,
      emoji: resolveReactionEmoji(type, explicitEmojiMap.get(type)),
      count,
      isOwn: ownTypes.has(type),
    });
  }
  return out;
}

function mapQuotedMessage(raw: unknown, currentUserId: string): VGenQuotedMessage | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const id = asString(rec.id);
  if (!id) return null;

  const user = asRecord(rec.user);
  const senderId = asString(user?.id) ?? asString(rec.user_id) ?? '';
  const senderHandle = asString(user?.username);
  const senderName = asString(user?.name) ?? senderHandle ?? 'VGen User';
  const text = typeof rec.text === 'string' ? rec.text.trim() : '';
  const attachments = (Array.isArray(rec.attachments) ? rec.attachments : [])
    .map(mapAttachment)
    .filter((a): a is VGenChatAttachment => a !== null);

  const hasImageAttachment = attachments.some((a) => a.type === 'image' || Boolean(a.imageUrl));
  let attachmentSummary: string | null = null;
  if (attachments.length > 0) {
    attachmentSummary = hasImageAttachment
      ? attachments.length > 1
        ? `${attachments.length} photos`
        : 'Photo'
      : attachments[0]?.title ?? 'Attachment';
  }

  return {
    id,
    text,
    senderName,
    senderHandle,
    isOwn: senderId === currentUserId,
    hasImageAttachment,
    attachmentSummary,
  };
}

function mapMessage(raw: unknown, currentUserId: string): VGenChatMessage | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const id = asString(rec.id);
  if (!id) return null;

  const rawType = asString(rec.type) ?? 'regular';
  const type: VGenChatMessage['type'] =
    rawType === 'deleted' ? 'deleted' : rawType === 'system' ? 'system' : 'regular';
  const text = typeof rec.text === 'string' ? rec.text.trim() : '';
  const attachmentsRaw = Array.isArray(rec.attachments) ? rec.attachments : [];
  const attachments = attachmentsRaw
    .map(mapAttachment)
    .filter((a): a is VGenChatAttachment => a !== null);

  // Skip empty internal Stream system notices (e.g. channel metadata pings).
  if (type === 'system' && text.length === 0 && attachments.length === 0) {
    return null;
  }

  const user = asRecord(rec.user);
  const senderId = asString(user?.id) ?? asString(rec.user_id) ?? 'unknown';
  const senderHandle = asString(user?.username);
  const senderName = asString(user?.name) ?? senderHandle ?? 'VGen User';
  const senderAvatarUrl = resolveVGenMediaUrl(asString(user?.image));

  const isPinned = rec.pinned === true;
  const pinnedAt = asString(rec.pinned_at);
  const reactions = mapReactions(rec, currentUserId);
  const quotedMessageId = asString(rec.quoted_message_id);
  const quotedMessage = mapQuotedMessage(rec.quoted_message, currentUserId);

  return {
    id,
    type,
    text: type === 'deleted' ? 'Message deleted' : text,
    createdAt: asString(rec.created_at),
    senderId,
    senderName,
    senderHandle,
    senderAvatarUrl,
    isOwn: senderId === currentUserId,
    isPinned,
    pinnedAt,
    reactions,
    quotedMessageId: quotedMessageId ?? quotedMessage?.id ?? null,
    quotedMessage,
    attachments,
  };
}

function summarizeMessageText(msg: VGenChatMessage): string {
  if (msg.text.length > 0) return msg.text;
  if (msg.attachments.length > 0) {
    const first = msg.attachments[0];
    if (first?.type === 'image' || first?.imageUrl) {
      return msg.attachments.length > 1 ? `Sent ${msg.attachments.length} images` : 'Sent an image';
    }
    return first?.title ? `Attachment: ${first.title}` : 'Sent an attachment';
  }
  return 'New message';
}

function mapChannelEntry(raw: unknown, currentUserId: string): VGenConversationSummary | null {
  const entry = asRecord(raw);
  if (!entry) return null;
  const ch = asRecord(entry.channel);
  if (!ch) return null;

  const channelType = asString(ch.type) ?? 'messaging';
  const channelId = asString(ch.id);
  const cid = asString(ch.cid) ?? (channelId ? `${channelType}:${channelId}` : null);
  if (!channelId || !cid) return null;

  const membersRaw = Array.isArray(entry.members) ? entry.members : [];
  let otherMember: Record<string, unknown> | null = null;
  let ownMember: Record<string, unknown> | null = null;
  for (const m of membersRaw) {
    const mRec = asRecord(m);
    if (!mRec) continue;
    const mUser = asRecord(mRec.user);
    const uid = asString(mRec.user_id) ?? asString(mUser?.id);
    if (uid === currentUserId) {
      ownMember = mRec;
    } else if (!otherMember) {
      otherMember = mRec;
    }
  }

  const otherUser = asRecord(otherMember?.user);
  const participantId = asString(otherMember?.user_id) ?? asString(otherUser?.id);
  const participantHandle = asString(otherUser?.username);
  const participantName =
    asString(otherUser?.name) ??
    participantHandle ??
    asString(ch.name) ??
    'VGen Conversation';
  const participantAvatarUrl = resolveVGenMediaUrl(
    asString(otherUser?.image) ?? asString(ch.image),
  );
  const participantOnline = otherUser?.online === true;

  const membership = asRecord(entry.membership);
  const isPinned = Boolean(
    membership?.pinned === true ||
      ownMember?.pinned === true ||
      asString(membership?.pinned_at) ||
      asString(ownMember?.pinned_at),
  );
  const isArchived = Boolean(
    ch.archived === true ||
      membership?.archived === true ||
      ownMember?.archived === true ||
      asString(membership?.archived_at) ||
      asString(ownMember?.archived_at),
  );

  let unreadCount = 0;
  const readList = Array.isArray(entry.read) ? entry.read : [];
  for (const r of readList) {
    const rRec = asRecord(r);
    const rUser = asRecord(rRec?.user);
    if (asString(rUser?.id) === currentUserId) {
      unreadCount = Math.max(0, asNumber(rRec?.unread_messages) ?? 0);
      break;
    }
  }

  const msgsRaw = Array.isArray(entry.messages) ? entry.messages : [];
  const mappedMsgs = msgsRaw
    .map((m) => mapMessage(m, currentUserId))
    .filter((m): m is VGenChatMessage => m !== null);
  const lastMsg = mappedMsgs.length > 0 ? mappedMsgs[mappedMsgs.length - 1] : null;

  const updatedAt =
    lastMsg?.createdAt ??
    asString(ch.last_message_at) ??
    asString(ch.updated_at) ??
    asString(ch.created_at);

  return {
    id: cid,
    cid,
    channelType,
    channelId,
    participantId,
    participantName,
    participantHandle,
    participantAvatarUrl,
    participantOnline,
    lastMessagePreview: lastMsg ? summarizeMessageText(lastMsg) : 'Start the conversation',
    lastMessageSenderName: lastMsg ? lastMsg.senderName : null,
    lastMessageIsOwn: lastMsg ? lastMsg.isOwn : false,
    updatedAt,
    unreadCount,
    isPinned,
    isArchived,
    canonicalUrl: `${VGEN_HOSTS.web}/messages`,
  };
}

async function runWithStreamAuth<T>(
  transport: ResilientTransport,
  cache: StreamSessionCache,
  signal: AbortSignalLike | undefined,
  fn: (auth: StreamAuthState) => Promise<T>,
): Promise<T> {
  const auth = await cache.getValidAuth(transport, { signal });
  try {
    return await fn(auth);
  } catch (err) {
    if (isVGenError(err) && (err.code === 'AUTH_REQUIRED' || err.status === 401 || err.status === 403)) {
      cache.clear();
      const refreshed = await cache.getValidAuth(transport, { forceRefresh: true, signal });
      return fn(refreshed);
    }
    throw err;
  }
}

export async function fetchStreamConversations(
  transport: ResilientTransport,
  cache: StreamSessionCache,
  options?: {
    readonly limit?: number;
    readonly mode?: ConversationListMode;
    readonly includeArchived?: boolean;
    readonly signal?: AbortSignalLike;
  },
): Promise<VGenConversationSummary[]> {
  return runWithStreamAuth(transport, cache, options?.signal, async (auth) => {
    const mode: ConversationListMode =
      options?.mode ?? (options?.includeArchived ? 'all' : 'active');
    const filter: Record<string, unknown> = {
      members: { $in: [auth.userId] },
    };
    if (mode === 'active') {
      filter.archived = false;
    } else if (mode === 'archived') {
      filter.archived = true;
    }

    const payload = {
      filter_conditions: filter,
      sort: [{ field: 'last_message_at', direction: -1 }],
      limit: Math.min(50, Math.max(1, options?.limit ?? 30)),
      message_limit: 20,
      state: true,
      watch: false,
      presence: false,
    };

    const url = buildUrl(VGEN_HOSTS.streamApi, '/channels', {
      user_id: auth.userId,
      api_key: VGEN_STREAM_PUBLIC_KEY,
      payload: JSON.stringify(payload),
    });

    const raw = await transport.requestJson<unknown>(url, {
      headers: streamHeaders(auth.token),
      canonicalUrl: `${VGEN_HOSTS.web}/messages`,
      signal: options?.signal,
    });

    const channels = Array.isArray(asRecord(raw)?.channels)
      ? (asRecord(raw)?.channels as unknown[])
      : [];

    const mapped = channels
      .map((c) => mapChannelEntry(c, auth.userId))
      .filter((c): c is VGenConversationSummary => c !== null);

    mapped.sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      const ta = a.updatedAt ? Date.parse(a.updatedAt) : 0;
      const tb = b.updatedAt ? Date.parse(b.updatedAt) : 0;
      return tb - ta;
    });

    return mapped;
  });
}

export async function fetchConversationThread(
  transport: ResilientTransport,
  cache: StreamSessionCache,
  params: {
    readonly channelType: string;
    readonly channelId: string;
    readonly limit?: number;
    readonly beforeMessageId?: string | null;
    readonly signal?: AbortSignalLike;
  },
): Promise<VGenConversationThread> {
  return runWithStreamAuth(transport, cache, params.signal, async (auth) => {
    const limit = Math.min(80, Math.max(10, params.limit ?? 40));
    const url = buildUrl(
      VGEN_HOSTS.streamApi,
      `/channels/${encodeURIComponent(params.channelType)}/${encodeURIComponent(params.channelId)}/query`,
      {
        user_id: auth.userId,
        api_key: VGEN_STREAM_PUBLIC_KEY,
      },
    );

    const body: Record<string, unknown> = {
      state: true,
      watch: false,
      presence: false,
      messages: {
        limit,
        ...(params.beforeMessageId ? { id_lt: params.beforeMessageId } : {}),
      },
    };

    const raw = await transport.requestJson<unknown>(url, {
      method: 'POST',
      headers: streamHeaders(auth.token, true),
      body: JSON.stringify(body),
      canonicalUrl: `${VGEN_HOSTS.web}/messages`,
      signal: params.signal,
    });

    const rec = asRecord(raw);
    const conversation = mapChannelEntry(rec, auth.userId);
    if (!conversation) {
      throw new VGenError({
        code: 'PARSE_DRIFT',
        message: 'Could not decode VGen conversation details.',
        url,
        canonicalUrl: `${VGEN_HOSTS.web}/messages`,
        parser: 'stream-channel-query',
      });
    }

    const rawMsgs = Array.isArray(rec?.messages) ? (rec?.messages as unknown[]) : [];
    const messages = rawMsgs
      .map((m) => mapMessage(m, auth.userId))
      .filter((m): m is VGenChatMessage => m !== null);

    messages.sort((a, b) => {
      const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
      const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
      return ta - tb;
    });

    const rawPinned = Array.isArray(rec?.pinned_messages)
      ? (rec?.pinned_messages as unknown[])
      : [];
    const pinnedMap = new Map<string, VGenChatMessage>();
    for (const pm of rawPinned) {
      const mapped = mapMessage(pm, auth.userId);
      if (mapped) pinnedMap.set(mapped.id, { ...mapped, isPinned: true });
    }
    for (const m of messages) {
      if (m.isPinned && !pinnedMap.has(m.id)) {
        pinnedMap.set(m.id, m);
      }
    }
    const pinnedMessages = Array.from(pinnedMap.values()).sort((a, b) => {
      const ta = a.pinnedAt ? Date.parse(a.pinnedAt) : a.createdAt ? Date.parse(a.createdAt) : 0;
      const tb = b.pinnedAt ? Date.parse(b.pinnedAt) : b.createdAt ? Date.parse(b.createdAt) : 0;
      return tb - ta;
    });

    const firstRawId = rawMsgs.length > 0 ? asString(asRecord(rawMsgs[0])?.id) : null;

    return {
      conversation,
      messages,
      pinnedMessages,
      hasMore: rawMsgs.length >= limit,
      oldestMessageId: firstRawId ?? messages[0]?.id ?? null,
    };
  });
}

export async function uploadConversationAttachment(
  transport: ResilientTransport,
  cache: StreamSessionCache,
  params: {
    readonly channelType: string;
    readonly channelId: string;
    readonly kind: 'image' | 'file';
    readonly uri: string;
    readonly fileName: string;
    readonly mimeType: string;
    readonly fileSize?: number | null;
    readonly signal?: AbortSignalLike;
  },
): Promise<VGenUploadedAttachment> {
  return runWithStreamAuth(transport, cache, params.signal, async (auth) => {
    const segment = params.kind === 'image' ? 'image' : 'file';
    const url = buildUrl(
      VGEN_HOSTS.streamApi,
      `/channels/${encodeURIComponent(params.channelType)}/${encodeURIComponent(params.channelId)}/${segment}`,
      {
        user_id: auth.userId,
        api_key: VGEN_STREAM_PUBLIC_KEY,
      },
    );

    const raw = await transport.requestJson<unknown>(url, {
      method: 'POST',
      headers: streamHeaders(auth.token, false),
      fileUpload: {
        fieldName: 'file',
        uri: params.uri,
        fileName: params.fileName,
        mimeType: params.mimeType,
      },
      canonicalUrl: `${VGEN_HOSTS.web}/messages`,
      signal: params.signal,
    });

    const uploadedUrl = asString(asRecord(raw)?.file);
    if (!uploadedUrl) {
      throw new VGenError({
        code: 'PARSE_DRIFT',
        message: 'Upload succeeded but Stream did not return a file URL.',
        url,
        canonicalUrl: `${VGEN_HOSTS.web}/messages`,
        parser: 'stream-file-upload',
      });
    }

    return {
      kind: params.kind,
      url: uploadedUrl,
      fileName: params.fileName,
      mimeType: params.mimeType,
      fileSize: params.fileSize ?? null,
    };
  });
}

export async function sendConversationMessage(
  transport: ResilientTransport,
  cache: StreamSessionCache,
  params: {
    readonly channelType: string;
    readonly channelId: string;
    readonly text?: string;
    readonly attachments?: readonly VGenOutgoingAttachment[];
    readonly quotedMessageId?: string | null;
    readonly signal?: AbortSignalLike;
  },
): Promise<VGenChatMessage> {
  const cleaned = (params.text ?? '').trim();
  const attachments = params.attachments ?? [];
  if (!cleaned && attachments.length === 0) {
    throw new VGenError({
      code: 'HTTP_ERROR',
      message: 'Message text or an attachment is required.',
      url: VGEN_HOSTS.streamApi,
      canonicalUrl: `${VGEN_HOSTS.web}/messages`,
    });
  }

  return runWithStreamAuth(transport, cache, params.signal, async (auth) => {
    const url = buildUrl(
      VGEN_HOSTS.streamApi,
      `/channels/${encodeURIComponent(params.channelType)}/${encodeURIComponent(params.channelId)}/message`,
      {
        user_id: auth.userId,
        api_key: VGEN_STREAM_PUBLIC_KEY,
      },
    );

    const streamAttachments = attachments.map((att) =>
      att.kind === 'image'
        ? {
            type: 'image',
            image_url: att.url,
            fallback: att.fileName,
            ...(att.mimeType ? { mime_type: att.mimeType } : {}),
            ...(att.fileSize ? { file_size: att.fileSize } : {}),
          }
        : {
            type: 'file',
            asset_url: att.url,
            title: att.fileName,
            fallback: att.fileName,
            ...(att.mimeType ? { mime_type: att.mimeType } : {}),
            ...(att.fileSize ? { file_size: att.fileSize } : {}),
          },
    );

    const messagePayload: Record<string, unknown> = {
      text: cleaned,
      ...(streamAttachments.length > 0 ? { attachments: streamAttachments } : {}),
      ...(params.quotedMessageId ? { quoted_message_id: params.quotedMessageId } : {}),
    };

    const raw = await transport.requestJson<unknown>(url, {
      method: 'POST',
      headers: streamHeaders(auth.token, true),
      body: JSON.stringify({ message: messagePayload }),
      canonicalUrl: `${VGEN_HOSTS.web}/messages`,
      signal: params.signal,
    });

    const msg = mapMessage(asRecord(raw)?.message ?? raw, auth.userId);
    if (!msg) {
      throw new VGenError({
        code: 'PARSE_DRIFT',
        message: 'Message was sent but response could not be parsed.',
        url,
        canonicalUrl: `${VGEN_HOSTS.web}/messages`,
        parser: 'stream-send-message',
      });
    }
    return msg;
  });
}

export async function addMessageReaction(
  transport: ResilientTransport,
  cache: StreamSessionCache,
  params: {
    readonly messageId: string;
    readonly reactionType: string;
    readonly signal?: AbortSignalLike;
  },
): Promise<VGenChatMessage | null> {
  return runWithStreamAuth(transport, cache, params.signal, async (auth) => {
    const url = buildUrl(
      VGEN_HOSTS.streamApi,
      `/messages/${encodeURIComponent(params.messageId)}/reaction`,
      {
        user_id: auth.userId,
        api_key: VGEN_STREAM_PUBLIC_KEY,
      },
    );

    const raw = await transport.requestJson<unknown>(url, {
      method: 'POST',
      headers: streamHeaders(auth.token, true),
      body: JSON.stringify({
        reaction: { type: params.reactionType },
      }),
      canonicalUrl: `${VGEN_HOSTS.web}/messages`,
      signal: params.signal,
    });

    return mapMessage(asRecord(raw)?.message, auth.userId);
  });
}

export async function removeMessageReaction(
  transport: ResilientTransport,
  cache: StreamSessionCache,
  params: {
    readonly messageId: string;
    readonly reactionType: string;
    readonly signal?: AbortSignalLike;
  },
): Promise<VGenChatMessage | null> {
  return runWithStreamAuth(transport, cache, params.signal, async (auth) => {
    const url = buildUrl(
      VGEN_HOSTS.streamApi,
      `/messages/${encodeURIComponent(params.messageId)}/reaction/${encodeURIComponent(params.reactionType)}`,
      {
        user_id: auth.userId,
        api_key: VGEN_STREAM_PUBLIC_KEY,
      },
    );

    const raw = await transport.requestJson<unknown>(url, {
      method: 'DELETE',
      headers: streamHeaders(auth.token, false),
      canonicalUrl: `${VGEN_HOSTS.web}/messages`,
      signal: params.signal,
    });

    return mapMessage(asRecord(raw)?.message, auth.userId);
  });
}

export async function setMessagePinned(
  transport: ResilientTransport,
  cache: StreamSessionCache,
  params: {
    readonly messageId: string;
    readonly pinned: boolean;
    readonly signal?: AbortSignalLike;
  },
): Promise<VGenChatMessage | null> {
  return runWithStreamAuth(transport, cache, params.signal, async (auth) => {
    const url = buildUrl(
      VGEN_HOSTS.streamApi,
      `/messages/${encodeURIComponent(params.messageId)}`,
      {
        user_id: auth.userId,
        api_key: VGEN_STREAM_PUBLIC_KEY,
      },
    );

    const raw = await transport.requestJson<unknown>(url, {
      method: 'PUT',
      headers: streamHeaders(auth.token, true),
      body: JSON.stringify({
        set: { pinned: params.pinned },
      }),
      canonicalUrl: `${VGEN_HOSTS.web}/messages`,
      signal: params.signal,
    });

    return mapMessage(asRecord(raw)?.message ?? raw, auth.userId);
  });
}

export async function setConversationPinned(
  transport: ResilientTransport,
  cache: StreamSessionCache,
  params: {
    readonly channelType: string;
    readonly channelId: string;
    readonly pinned: boolean;
    readonly signal?: AbortSignalLike;
  },
): Promise<boolean> {
  await runWithStreamAuth(transport, cache, params.signal, async (auth) => {
    const url = buildUrl(
      VGEN_HOSTS.streamApi,
      `/channels/${encodeURIComponent(params.channelType)}/${encodeURIComponent(params.channelId)}/member/${encodeURIComponent(auth.userId)}`,
      {
        user_id: auth.userId,
        api_key: VGEN_STREAM_PUBLIC_KEY,
      },
    );

    await transport.requestVoid(url, {
      method: 'PATCH',
      headers: streamHeaders(auth.token, true),
      body: JSON.stringify({
        set: { pinned: params.pinned },
      }),
      canonicalUrl: `${VGEN_HOSTS.web}/messages`,
      signal: params.signal,
    });
  });
  return true;
}

export async function setConversationArchived(
  transport: ResilientTransport,
  cache: StreamSessionCache,
  params: {
    readonly channelType: string;
    readonly channelId: string;
    readonly archived: boolean;
    readonly signal?: AbortSignalLike;
  },
): Promise<boolean> {
  await runWithStreamAuth(transport, cache, params.signal, async (auth) => {
    const url = buildUrl(
      VGEN_HOSTS.streamApi,
      `/channels/${encodeURIComponent(params.channelType)}/${encodeURIComponent(params.channelId)}/member/${encodeURIComponent(auth.userId)}`,
      {
        user_id: auth.userId,
        api_key: VGEN_STREAM_PUBLIC_KEY,
      },
    );

    await transport.requestVoid(url, {
      method: 'PATCH',
      headers: streamHeaders(auth.token, true),
      body: JSON.stringify({
        set: { archived: params.archived },
      }),
      canonicalUrl: `${VGEN_HOSTS.web}/messages`,
      signal: params.signal,
    });
  });
  return true;
}

export async function fetchUserBlockStatus(
  transport: ResilientTransport,
  targetUserId: string,
  signal?: AbortSignalLike,
): Promise<VGenUserBlockStatus> {
  const url = buildUrl(VGEN_HOSTS.api, `/user/blocks/${encodeURIComponent(targetUserId)}`);
  try {
    const raw = await transport.requestJson<unknown>(url, {
      canonicalUrl: `${VGEN_HOSTS.web}/messages`,
      signal,
    });
    const rec = asRecord(raw);
    return {
      isSelfBlocked: rec?.isSelfBlocked === true,
      isOtherBlocked: rec?.isOtherBlocked === true,
    };
  } catch {
    return { isSelfBlocked: false, isOtherBlocked: false };
  }
}

export async function setUserBlocked(
  transport: ResilientTransport,
  cache: StreamSessionCache,
  params: {
    readonly targetUserId: string;
    readonly blocked: boolean;
    readonly signal?: AbortSignalLike;
  },
): Promise<boolean> {
  const vgenUrl = buildUrl(
    VGEN_HOSTS.api,
    `/user/blocks/${encodeURIComponent(params.targetUserId)}`,
  );

  const vgenPromise = transport.requestVoid(vgenUrl, {
    method: params.blocked ? 'POST' : 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: params.blocked ? JSON.stringify({ blockedUserID: params.targetUserId }) : undefined,
    canonicalUrl: `${VGEN_HOSTS.web}/messages`,
    signal: params.signal,
  });

  const streamPromise = runWithStreamAuth(transport, cache, params.signal, async (auth) => {
    const streamUrl = buildUrl(
      VGEN_HOSTS.streamApi,
      params.blocked ? '/users/block' : '/users/unblock',
      {
        user_id: auth.userId,
        api_key: VGEN_STREAM_PUBLIC_KEY,
      },
    );
    await transport.requestVoid(streamUrl, {
      method: 'POST',
      headers: streamHeaders(auth.token, true),
      body: JSON.stringify({
        blocked_user_id: params.targetUserId,
        user_id: auth.userId,
      }),
      canonicalUrl: `${VGEN_HOSTS.web}/messages`,
      signal: params.signal,
    });
  });

  const results = await Promise.allSettled([vgenPromise, streamPromise]);
  const anyOk = results.some((r) => r.status === 'fulfilled');
  if (!anyOk) {
    const firstErr = results.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
    throw firstErr?.reason ?? new VGenError({
      code: 'HTTP_ERROR',
      message: params.blocked ? 'Could not block user.' : 'Could not unblock user.',
      url: vgenUrl,
      canonicalUrl: `${VGEN_HOSTS.web}/messages`,
    });
  }
  return true;
}

export async function reportChatUser(
  transport: ResilientTransport,
  cache: StreamSessionCache,
  params: {
    readonly targetUserId: string;
    readonly reason: VGenReportReasonCode;
    readonly details?: string;
    readonly signal?: AbortSignalLike;
  },
): Promise<boolean> {
  const details = (params.details ?? '').trim();
  const reasonSummary = details ? `${params.reason}: ${details}` : params.reason;

  const streamPromise = runWithStreamAuth(transport, cache, params.signal, async (auth) => {
    const url = buildUrl(VGEN_HOSTS.streamApi, '/moderation/flag', {
      user_id: auth.userId,
      api_key: VGEN_STREAM_PUBLIC_KEY,
    });
    await transport.requestVoid(url, {
      method: 'POST',
      headers: streamHeaders(auth.token, true),
      body: JSON.stringify({
        target_user_id: params.targetUserId,
        reason: reasonSummary,
      }),
      canonicalUrl: `${VGEN_HOSTS.web}/messages`,
      signal: params.signal,
    });
  });

  const vgenUrl = buildUrl(VGEN_HOSTS.api, '/reports');
  const vgenPromise = transport.requestVoid(vgenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      reportedResource: 'USER',
      reportedUserID: params.targetUserId,
      reason: params.reason,
      additionalDetails: details,
    }),
    canonicalUrl: `${VGEN_HOSTS.web}/messages`,
    signal: params.signal,
  });

  const results = await Promise.allSettled([streamPromise, vgenPromise]);
  const anyOk = results.some((r) => r.status === 'fulfilled');
  if (!anyOk) {
    const firstErr = results.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
    throw firstErr?.reason ?? new VGenError({
      code: 'HTTP_ERROR',
      message: 'Could not submit user report.',
      url: vgenUrl,
      canonicalUrl: `${VGEN_HOSTS.web}/messages`,
    });
  }
  return true;
}

export async function markConversationRead(
  transport: ResilientTransport,
  cache: StreamSessionCache,
  params: {
    readonly channelType: string;
    readonly channelId: string;
    readonly signal?: AbortSignalLike;
  },
): Promise<boolean> {
  try {
    await runWithStreamAuth(transport, cache, params.signal, async (auth) => {
      const url = buildUrl(
        VGEN_HOSTS.streamApi,
        `/channels/${encodeURIComponent(params.channelType)}/${encodeURIComponent(params.channelId)}/read`,
        {
          user_id: auth.userId,
          api_key: VGEN_STREAM_PUBLIC_KEY,
        },
      );
      await transport.requestVoid(url, {
        method: 'POST',
        headers: streamHeaders(auth.token, true),
        body: '{}',
        canonicalUrl: `${VGEN_HOSTS.web}/messages`,
        signal: params.signal,
      });
    });
    return true;
  } catch {
    return false;
  }
}
