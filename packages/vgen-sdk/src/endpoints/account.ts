import { VGEN_HOSTS } from '../config/hosts';
import { buildUrl, vgenUrls } from '../config/routes';
import type { AbortSignalLike, ResilientTransport } from '../core/transport';
import { moneyFromMinor, type Money } from '../core/currency';
import { mapArtistSummary } from '../mappers/entities';
import {
  mapVGenNotificationPayload,
  type NotificationInAppTarget,
} from '../mappers/notifications';
import type { ArtistSummary } from '../schemas/common';

export type { NotificationInAppTarget };

export interface AuthSessionUser extends ArtistSummary {
  readonly userId: string;
  readonly email?: string | null;
}

export type NotificationCategory =
  | 'ALL'
  | 'ARTIST'
  | 'SHOP'
  | 'MY_REQUESTS'
  | 'MY_ORDERS'
  | 'UPDATES'
  | 'CHARACTERS'
  | 'CHALLENGES';

export interface NotificationFeedParams {
  readonly category?: NotificationCategory;
  readonly offsetDate?: string;
  readonly signal?: AbortSignalLike;
}

export interface VGenNotificationItem {
  readonly id: string;
  readonly activityCode: number | null;
  readonly title: string;
  readonly body: string;
  readonly category: string | null;
  readonly actorAvatarUrl: string | null;
  readonly previewImageUrl: string | null;
  readonly previewImageWidth?: number;
  readonly previewImageHeight?: number;
  readonly createdAt: string | null;
  readonly isRead: boolean;
  readonly targetUrl: string;
  readonly inAppTarget: NotificationInAppTarget | null;
}

export interface VGenOrderSummary {
  readonly id: string;
  readonly title: string;
  readonly status: string;
  readonly counterpartName: string;
  readonly price: Money | null;
  readonly updatedAt: string | null;
  readonly canonicalUrl: string;
}

export interface VGenCartSummary {
  readonly totalItems: number;
  readonly sellerCount: number;
  readonly canonicalUrl: string;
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

/**
 * Verifies the active session via `GET api.vgen.co/user/session?withToken=false`.
 * Returns `null` cleanly when unauthenticated (HTTP 401/403).
 */
export async function fetchCurrentSession(
  transport: ResilientTransport,
  signal?: AbortSignalLike,
): Promise<AuthSessionUser | null> {
  const url = buildUrl(VGEN_HOSTS.api, '/user/session', { withToken: false });
  try {
    const raw = await transport.requestJson<unknown>(url, { signal });
    const rec = asRecord(raw);
    if (!rec) return null;

    const userObj = asRecord(rec.user) ?? rec;
    const userId = asString(userObj.userID) ?? asString(userObj.id) ?? asString(userObj._id);
    if (!userId) return null;

    const summary = mapArtistSummary(userObj);
    return {
      ...summary,
      userId,
      email: asString(userObj.email),
    };
  } catch {
    return null;
  }
}

export async function fetchMyCarts(
  transport: ResilientTransport,
  signal?: AbortSignalLike,
): Promise<VGenCartSummary> {
  const url = buildUrl(VGEN_HOSTS.api, '/shop/cart/my-carts');
  try {
    const raw = await transport.requestJson<unknown>(url, { signal });
    const list = Array.isArray(raw)
      ? raw
      : asRecord(raw)?.carts && Array.isArray(asRecord(raw)?.carts)
        ? (asRecord(raw)?.carts as unknown[])
        : [];

    let totalItems = 0;
    for (const cart of list) {
      const rec = asRecord(cart);
      const items = rec?.items ?? rec?.products;
      if (Array.isArray(items)) {
        totalItems += items.length;
      } else {
        totalItems += 1;
      }
    }

    return {
      totalItems,
      sellerCount: list.length,
      canonicalUrl: `${VGEN_HOSTS.web}/shop/cart`,
    };
  } catch {
    return {
      totalItems: 0,
      sellerCount: 0,
      canonicalUrl: `${VGEN_HOSTS.web}/shop/cart`,
    };
  }
}

export async function fetchNotifications(
  transport: ResilientTransport,
  params?: NotificationFeedParams | AbortSignalLike,
): Promise<VGenNotificationItem[]> {
  const isSignalOnly =
    params !== undefined && typeof (params as AbortSignalLike).aborted === 'boolean';
  const resolved: NotificationFeedParams = isSignalOnly
    ? { signal: params as AbortSignalLike }
    : ((params as NotificationFeedParams | undefined) ?? {});

  const query: Record<string, string | number | boolean | undefined> = {
    notificationCategory: resolved.category ?? 'ALL',
  };
  if (resolved.offsetDate) {
    query.offsetDate = resolved.offsetDate;
  }

  const url = buildUrl(VGEN_HOSTS.api, '/user/notifications/latest', query);
  const raw = await transport.requestJson<unknown>(url, { signal: resolved.signal });
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(asRecord(raw)?.notifications)
      ? (asRecord(raw)?.notifications as unknown[])
      : [];

  const out: VGenNotificationItem[] = [];
  for (const item of list) {
    const rec = asRecord(item);
    if (!rec) continue;
    const id = asString(rec.notificationID) ?? asString(rec._id) ?? asString(rec.id);
    if (!id) continue;

    const mapped = mapVGenNotificationPayload(rec);
    const isRead =
      typeof rec.isUnread === 'boolean'
        ? !rec.isUnread
        : rec.isRead === true || rec.read === true;

    out.push({
      id,
      activityCode: asNumber(rec.activityCode),
      title: mapped.title,
      body: mapped.body,
      category:
        asString(rec.notificationCategory) ??
        asString(rec.category) ??
        asString(rec.type),
      actorAvatarUrl: mapped.actorAvatarUrl,
      previewImageUrl: mapped.previewImageUrl,
      previewImageWidth: mapped.previewImageWidth,
      previewImageHeight: mapped.previewImageHeight,
      createdAt: asString(rec.created) ?? asString(rec.createdAt),
      isRead,
      targetUrl: mapped.targetUrl,
      inAppTarget: mapped.inAppTarget,
    });
  }
  return out;
}

export async function markNotificationsRead(
  transport: ResilientTransport,
  options: {
    readonly markAll?: boolean;
    readonly notificationIds?: readonly string[];
    readonly signal?: AbortSignalLike;
  },
): Promise<boolean> {
  const url = buildUrl(VGEN_HOSTS.api, '/user/notifications/unread');
  const payload = options.markAll
    ? { shouldMarkAllAsRead: true }
    : { notificationIDs: options.notificationIds ?? [] };
  try {
    await transport.requestVoid(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: options.signal,
    });
    return true;
  } catch {
    return false;
  }
}

export async function fetchActiveOrders(
  transport: ResilientTransport,
  signal?: AbortSignalLike,
): Promise<VGenOrderSummary[]> {
  const url = buildUrl(VGEN_HOSTS.api, '/commission/commissions', { limit: 30 });
  try {
    const raw = await transport.requestJson<unknown>(url, { signal });
    const list = Array.isArray(raw)
      ? raw
      : Array.isArray(asRecord(raw)?.commissions)
        ? (asRecord(raw)?.commissions as unknown[])
        : Array.isArray(asRecord(raw)?.orders)
          ? (asRecord(raw)?.orders as unknown[])
          : [];

    const out: VGenOrderSummary[] = [];
    for (const item of list) {
      const rec = asRecord(item);
      if (!rec) continue;
      const id = asString(rec.commissionID) ?? asString(rec.orderID) ?? asString(rec._id);
      if (!id) continue;
      const artist = asRecord(rec.artist) ?? asRecord(rec.client) ?? asRecord(rec.user);
      const total = asNumber(rec.totalPrice) ?? asNumber(rec.basePrice) ?? asNumber(rec.price);
      const currency = asString(rec.currency) ?? 'USD';
      out.push({
        id,
        title: asString(rec.serviceName) ?? asString(rec.title) ?? 'Commission Order',
        status: asString(rec.status) ?? 'ACTIVE',
        counterpartName:
          asString(artist?.displayName) ?? asString(artist?.username) ?? 'VGen Creator',
        price: total !== null ? moneyFromMinor(total, currency) : null,
        updatedAt: asString(rec.modified) ?? asString(rec.updatedAt) ?? asString(rec.created),
        canonicalUrl: `${VGEN_HOSTS.web}/commissions`,
      });
    }
    return out;
  } catch {
    return [];
  }
}
