import { describe, expect, it } from 'vitest';
import {
  createVGenClient,
  InMemorySessionStore,
  type HttpRequest,
  type HttpResponse,
  type HttpTransport,
} from '../../src/index';

class RecordingTransport implements HttpTransport {
  readonly calls: HttpRequest[] = [];

  constructor(
    private readonly handler: (req: HttpRequest) => { status: number; body: unknown },
  ) {}

  async send(request: HttpRequest): Promise<HttpResponse> {
    this.calls.push(request);
    const res = this.handler(request);
    const isString = typeof res.body === 'string';
    const text = isString ? (res.body as string) : JSON.stringify(res.body);
    return {
      status: res.status,
      headers: { 'content-type': isString ? 'text/html' : 'application/json' },
      text: async () => text,
      json: async <T = unknown>() => JSON.parse(text) as T,
    };
  }
}

describe('Phase 3 account & __NEXT_DATA__ contract tests', () => {
  it('injects Bearer token + Cookie from SessionStore and reads account endpoints', async () => {
    const sessionStore = new InMemorySessionStore('sid=abc123', 'jwt-token-xyz');
    const transport = new RecordingTransport((req) => {
      if (req.url.includes('/user/session')) {
        return {
          status: 200,
          body: {
            userID: 'usr-001',
            streamToken: { secret: 'stream-jwt-secret', expires: Math.floor(Date.now() / 1000) + 3600 },
            user: {
              userID: 'usr-001',
              username: 'greg_art',
              displayName: 'Greg',
              avatarURL: 'https://storage.vgen.co/uploads/usr-001/av.webp',
              moderation: { role: 'VERIFIED' },
            },
          },
        };
      }
      if (req.url.includes('/shop/cart/my-carts')) {
        return { status: 200, body: [{ items: [{ id: 'p1' }, { id: 'p2' }] }] };
      }
      if (req.url.includes('/user/notifications/latest')) {
        return {
          status: 200,
          body: [
            {
              notificationID: 'n-1',
              activityCode: 2,
              notificationCategory: 'MY_REQUESTS',
              isUnread: true,
              created: '2026-12-08T12:00:00.000Z',
              users: [
                {
                  username: 'shika',
                  displayName: 'Shika',
                  avatarURL: 'https://storage.vgen.co/uploads/shika/av.webp',
                },
              ],
              commissions: [{ commissionID: 'comm-42', projectName: 'Chibi Icon' }],
              relatedCommissionIDs: ['comm-42'],
            },
            {
              notificationID: 'n-2',
              activityCode: 91,
              notificationCategory: 'UPDATES',
              isUnread: false,
              created: '2026-12-07T10:00:00.000Z',
              users: [{ username: 'suiika', displayName: 'suiika' }],
              followerUpdate: {
                services: [
                  {
                    serviceID: 'svc-88',
                    serviceName: 'Live2D Rigging',
                    galleryItems: [{ url: 'https://storage.vgen.co/uploads/suiika/svc.webp' }],
                  },
                ],
                batchedFollowerUpdates: [],
              },
            },
          ],
        };
      }
      if (req.url.includes('/user/notifications/unread') && req.method === 'PATCH') {
        return { status: 200, body: { ok: true } };
      }
      if (req.url.includes('chat.stream-io-api.com/channels/messaging/') && req.url.includes('/query')) {
        return {
          status: 201,
          body: {
            channel: {
              id: 'chan-1',
              type: 'messaging',
              cid: 'messaging:chan-1',
              last_message_at: '2026-12-10T17:30:30.000Z',
            },
            members: [
              { user_id: 'usr-001', user: { id: 'usr-001', username: 'greg_art', name: 'Greg' } },
              {
                user_id: 'usr-shika',
                user: {
                  id: 'usr-shika',
                  username: 'shika',
                  name: 'Shika',
                  image: 'https://storage.vgen.co/uploads/shika/av.webp',
                  online: true,
                },
              },
            ],
            read: [{ user: { id: 'usr-001' }, unread_messages: 1 }],
            messages: [
              {
                id: 'm-1',
                type: 'regular',
                text: 'Sketch is ready!',
                created_at: '2026-12-10T17:30:30.000Z',
                user: { id: 'usr-shika', username: 'shika', name: 'Shika' },
                attachments: [],
              },
              {
                id: 'm-sys-empty',
                type: 'system',
                text: '',
                created_at: '2026-12-10T17:30:31.000Z',
                user: { id: 'system_user_id' },
                attachments: [],
              },
            ],
          },
        };
      }
      if (req.url.includes('chat.stream-io-api.com/channels/messaging/') && req.url.includes('/image')) {
        return {
          status: 201,
          body: { file: 'https://us-east.stream-io-cdn.com/uploads/ref-sketch.png' },
        };
      }
      if (req.url.includes('chat.stream-io-api.com/channels/messaging/') && req.url.includes('/file')) {
        return {
          status: 201,
          body: { file: 'https://us-east.stream-io-cdn.com/uploads/brief.pdf' },
        };
      }
      if (req.url.includes('chat.stream-io-api.com/messages/') && req.url.includes('/reaction/') && req.method === 'DELETE') {
        return {
          status: 200,
          body: {
            message: {
              id: 'm-1',
              type: 'regular',
              text: 'Sketch is ready!',
              created_at: '2026-12-10T17:30:30.000Z',
              user: { id: 'usr-shika', username: 'shika', name: 'Shika' },
              reaction_counts: {},
              own_reactions: [],
              attachments: [],
            },
          },
        };
      }
      if (req.url.includes('chat.stream-io-api.com/messages/') && req.url.includes('/reaction') && req.method === 'POST') {
        return {
          status: 201,
          body: {
            message: {
              id: 'm-1',
              type: 'regular',
              text: 'Sketch is ready!',
              created_at: '2026-12-10T17:30:30.000Z',
              user: { id: 'usr-shika', username: 'shika', name: 'Shika' },
              reaction_counts: { love: 1 },
              own_reactions: [{ type: 'love', user_id: 'usr-001' }],
              attachments: [],
            },
          },
        };
      }
      if (req.url.includes('chat.stream-io-api.com/messages/') && req.method === 'PUT') {
        const body = req.body ? (JSON.parse(req.body) as { set?: { pinned?: boolean } }) : {};
        return {
          status: 200,
          body: {
            message: {
              id: 'm-1',
              type: 'regular',
              text: 'Sketch is ready!',
              created_at: '2026-12-10T17:30:30.000Z',
              pinned: body.set?.pinned === true,
              pinned_at: body.set?.pinned ? '2026-12-10T17:35:00.000Z' : null,
              user: { id: 'usr-shika', username: 'shika', name: 'Shika' },
              attachments: [],
            },
          },
        };
      }
      if (req.url.includes('chat.stream-io-api.com/channels/messaging/') && req.url.includes('/member/') && req.method === 'PATCH') {
        return { status: 200, body: { channel_member: { pinned: true, archived: true } } };
      }
      if (req.url.includes('/user/blocks/') && req.method === 'GET') {
        return { status: 200, body: { isSelfBlocked: false, isOtherBlocked: false } };
      }
      if (req.url.includes('/user/blocks/') && (req.method === 'POST' || req.method === 'DELETE')) {
        return { status: 200, body: { ok: true } };
      }
      if (req.url.includes('chat.stream-io-api.com/users/block') || req.url.includes('chat.stream-io-api.com/users/unblock')) {
        return { status: 200, body: { ok: true } };
      }
      if (req.url.includes('chat.stream-io-api.com/moderation/flag') || req.url.includes('api.vgen.co/reports')) {
        return { status: 201, body: { ok: true } };
      }
      if (req.url.includes('chat.stream-io-api.com/channels/messaging/') && req.url.includes('/message')) {
        const parsed = req.body
          ? (JSON.parse(req.body) as {
              message?: { text?: string; attachments?: unknown[]; quoted_message_id?: string };
            })
          : {};
        return {
          status: 201,
          body: {
            message: {
              id: 'm-2',
              type: 'regular',
              text: parsed.message?.text ?? 'Looks amazing, thank you!',
              created_at: '2026-12-10T17:31:00.000Z',
              user: { id: 'usr-001', username: 'greg_art', name: 'Greg' },
              attachments: parsed.message?.attachments ?? [],
              ...(parsed.message?.quoted_message_id
                ? {
                    quoted_message_id: parsed.message.quoted_message_id,
                    quoted_message: {
                      id: parsed.message.quoted_message_id,
                      text: 'Sketch is ready!',
                      user: { id: 'usr-shika', username: 'shika', name: 'Shika' },
                    },
                  }
                : {}),
            },
          },
        };
      }
      if (req.url.includes('chat.stream-io-api.com/channels/messaging/') && req.url.includes('/read')) {
        return { status: 200, body: {} };
      }
      if (req.url.includes('chat.stream-io-api.com/channels')) {
        return {
          status: 200,
          body: {
            channels: [
              {
                channel: {
                  id: 'chan-1',
                  type: 'messaging',
                  cid: 'messaging:chan-1',
                  last_message_at: '2026-12-10T17:30:30.000Z',
                },
                members: [
                  { user_id: 'usr-001', user: { id: 'usr-001', username: 'greg_art', name: 'Greg' } },
                  {
                    user_id: 'usr-shika',
                    user: {
                      id: 'usr-shika',
                      username: 'shika',
                      name: 'Shika',
                      image: 'https://storage.vgen.co/uploads/shika/av.webp',
                      online: true,
                    },
                  },
                ],
                read: [{ user: { id: 'usr-001' }, unread_messages: 1 }],
                messages: [
                  {
                    id: 'm-1',
                    type: 'regular',
                    text: 'Sketch is ready!',
                    created_at: '2026-12-10T17:30:30.000Z',
                    user: { id: 'usr-shika', username: 'shika', name: 'Shika' },
                    attachments: [],
                  },
                  {
                    id: 'm-sys-empty',
                    type: 'system',
                    text: '',
                    created_at: '2026-12-10T17:30:31.000Z',
                    user: { id: 'system_user_id' },
                    attachments: [],
                  },
                ],
              },
            ],
          },
        };
      }
      if (req.url.includes('/commission/commissions')) {
        return {
          status: 200,
          body: [
            {
              commissionID: 'ord-1',
              serviceName: 'Pixel Headshot',
              status: 'WIP',
              totalPrice: 4000,
              currency: 'USD',
              artist: { displayName: 'Shika' },
            },
          ],
        };
      }
      return { status: 404, body: {} };
    });

    const client = createVGenClient({ transport, sessionStore });

    const session = await client.account.getSession();
    expect(session).toMatchObject({ userId: 'usr-001', handle: 'greg_art', isVerified: true });
    expect(transport.calls[0]?.headers?.Authorization).toBe('Bearer jwt-token-xyz');
    expect(transport.calls[0]?.headers?.Cookie).toBe('sid=abc123');

    const cart = await client.account.getMyCarts();
    expect(cart).toMatchObject({ totalItems: 2, sellerCount: 1 });

    const notifs = await client.account.getNotifications({ category: 'ALL' });
    expect(notifs).toHaveLength(2);
    expect(notifs[0]?.title).toBe('Shika sent you a new Proposal');
    expect(notifs[0]?.body).toContain('Chibi Icon');
    expect(notifs[0]?.isRead).toBe(false);
    expect(notifs[0]?.actorAvatarUrl).toBe('https://storage.vgen.co/uploads/shika/av.webp');
    expect(notifs[1]?.title).toBe('suiika opened commissions!');
    expect(notifs[1]?.isRead).toBe(true);
    expect(notifs[1]?.inAppTarget).toMatchObject({
      kind: 'service',
      handle: 'suiika',
      id: 'svc-88',
    });

    const marked = await client.account.markNotificationsRead({ markAll: true });
    expect(marked).toBe(true);

    const convs = await client.account.getConversations();
    expect(convs).toHaveLength(1);
    const streamCall = transport.calls.find((c) => c.url.includes('chat.stream-io-api.com'));
    expect(streamCall?.headers?.Cookie).toBeUndefined();
    expect(streamCall?.headers?.Authorization).toBe('stream-jwt-secret');
    expect(convs[0]?.participantName).toBe('Shika');
    expect(convs[0]?.participantHandle).toBe('shika');
    expect(convs[0]?.lastMessagePreview).toBe('Sketch is ready!');
    expect(convs[0]?.unreadCount).toBe(1);
    expect(convs[0]?.channelId).toBe('chan-1');

    const thread = await client.account.getConversationThread({
      channelType: 'messaging',
      channelId: 'chan-1',
    });
    expect(thread.messages).toHaveLength(1);
    expect(thread.messages[0]?.text).toBe('Sketch is ready!');
    expect(thread.messages[0]?.isOwn).toBe(false);

    const sent = await client.account.sendMessage({
      channelType: 'messaging',
      channelId: 'chan-1',
      text: 'Looks amazing, thank you! ✨🎨',
    });
    expect(sent.text).toBe('Looks amazing, thank you! ✨🎨');
    expect(sent.isOwn).toBe(true);

    const uploadedImg = await client.account.uploadMessageAttachment({
      channelType: 'messaging',
      channelId: 'chan-1',
      kind: 'image',
      uri: 'file:///tmp/ref-sketch.png',
      fileName: 'ref-sketch.png',
      mimeType: 'image/png',
    });
    expect(uploadedImg.url).toBe('https://us-east.stream-io-cdn.com/uploads/ref-sketch.png');

    const sentWithImg = await client.account.sendMessage({
      channelType: 'messaging',
      channelId: 'chan-1',
      text: '',
      attachments: [uploadedImg],
    });
    expect(sentWithImg.attachments).toHaveLength(1);
    expect(sentWithImg.attachments[0]?.imageUrl).toBe(
      'https://us-east.stream-io-cdn.com/uploads/ref-sketch.png',
    );

    const quotedReply = await client.account.sendMessage({
      channelType: 'messaging',
      channelId: 'chan-1',
      text: 'Replying to your sketch!',
      quotedMessageId: 'm-1',
    });
    expect(quotedReply.quotedMessageId).toBe('m-1');
    expect(quotedReply.quotedMessage?.text).toBe('Sketch is ready!');
    expect(quotedReply.quotedMessage?.senderName).toBe('Shika');

    const reacted = await client.account.addMessageReaction({
      messageId: 'm-1',
      reactionType: 'love',
    });
    expect(reacted?.reactions).toEqual([{ type: 'love', emoji: '❤️', count: 1, isOwn: true }]);

    const unreacted = await client.account.removeMessageReaction({
      messageId: 'm-1',
      reactionType: 'love',
    });
    expect(unreacted?.reactions).toEqual([]);

    const pinnedMsg = await client.account.setMessagePinned({
      messageId: 'm-1',
      pinned: true,
    });
    expect(pinnedMsg?.isPinned).toBe(true);

    const pinnedConv = await client.account.setConversationPinned({
      channelType: 'messaging',
      channelId: 'chan-1',
      pinned: true,
    });
    expect(pinnedConv).toBe(true);

    const archivedConv = await client.account.setConversationArchived({
      channelType: 'messaging',
      channelId: 'chan-1',
      archived: true,
    });
    expect(archivedConv).toBe(true);

    const blockStatus = await client.account.getUserBlockStatus('usr-shika');
    expect(blockStatus).toEqual({ isSelfBlocked: false, isOtherBlocked: false });

    const blockedOk = await client.account.setUserBlocked({
      targetUserId: 'usr-shika',
      blocked: true,
    });
    expect(blockedOk).toBe(true);

    const reportedOk = await client.account.reportUser({
      targetUserId: 'usr-shika',
      reason: 'SCAMS',
      details: 'Suspicious payment link',
    });
    expect(reportedOk).toBe(true);

    const readOk = await client.account.markConversationRead({
      channelType: 'messaging',
      channelId: 'chan-1',
    });
    expect(readOk).toBe(true);

    const orders = await client.account.getActiveOrders();
    expect(orders[0]).toMatchObject({ title: 'Pixel Headshot', status: 'WIP' });
  });

  it('extracts __NEXT_DATA__ artist profiles and infers human-readable social labels', async () => {
    const nextData = {
      props: {
        pageProps: {
          user: {
            userID: 'u-pastell',
            username: 'pastell_vtuber',
            displayName: 'pastell_vtuber',
            bio: '3D Artist',
            links: [
              { url: 'https://x.com/pastell_vtuber', label: 'Link' },
              { url: 'https://x.com/pastell_vtuber/', label: 'Link' },
              { url: 'https://bsky.app/profile/pastell.bsky.social', label: 'Link' },
              { url: 'https://twitch.tv/pastell', type: 'other' },
            ],
          },
        },
      },
    };
    const html = `<!doctype html><html><head><title>pastell_vtuber</title></head><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(nextData)}</script></body></html>`;

    const transport = new RecordingTransport((req) => {
      if (req.url === 'https://vgen.co/pastell_vtuber') {
        return { status: 200, body: html };
      }
      return { status: 200, body: [] };
    });

    const client = createVGenClient({ transport });
    const profile = await client.artists.getProfile('pastell_vtuber');

    expect(profile.socials.map((s) => s.label)).toEqual(['X / Twitter', 'Bluesky', 'Twitch']);
  });

  it('parses VGen 2D exchange-rate matrix cleanly', async () => {
    const transport = new RecordingTransport(() => ({
      status: 200,
      body: {
        rates: {
          AED: { USD: 0.27 },
          USD: { USD: 1, EUR: 0.92, JPY: 152 },
        },
      },
    }));

    const client = createVGenClient({ transport });
    const rates = await client.rates.getExchangeRates();
    expect(rates.EUR).toBe(0.92);
    expect(rates.JPY).toBe(152);
  });

  it('maps shopReviewStats ratings, product licenseInfo/refundPolicy terms, and Artists+ directory', async () => {
    const prodNextData = {
      props: {
        pageProps: {
          product: {
            productID: 'prod-12345678',
            userID: 'u-chaliz',
            productName: 'LizMeta Model',
            basePrice: 12900,
            currency: 'USD',
            shopReviewStats: { averageRating: 5, totalReviews: 1170 },
            licenseInfo: {
              personal: { isEnabled: true, isExtraCost: false, basePrice: 0 },
              commercialContent: { isEnabled: true, isExtraCost: true, basePrice: 1000 },
              commercialMerchandising: { isEnabled: false, isExtraCost: false, basePrice: 0 },
            },
            refundPolicy: { isEnabled: false, tagline: '', details: '' },
          },
        },
      },
    };
    const prodHtml = `<html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(prodNextData)}</script></body></html>`;

    const transport = new RecordingTransport((req) => {
      if (req.url.includes('/shop/products/search')) {
        return {
          status: 200,
          body: {
            nextCursor: null,
            products: [
              {
                productID: 'prod-12345678',
                productName: 'LizMeta Model',
                basePrice: 12900,
                currency: 'USD',
                shopReviewStats: { averageRating: 5, totalReviews: 1170 },
                user: { username: 'Chaliz', displayName: 'Chaliz' },
              },
            ],
          },
        };
      }
      if (req.url.includes('/Chaliz/product/')) {
        return { status: 200, body: prodHtml };
      }
      if (req.url.includes('/discoverability/portfolio/showcases/feed/top')) {
        return {
          status: 200,
          body: {
            hasMore: false,
            showcases: [
              {
                showcaseID: 'sc-a1',
                title: 'Art 1',
                tags: ['vtuber', 'oc'],
                showcaseItems: [{ url: 'https://storage.vgen.co/uploads/a/1.webp' }],
                likeCount: 10,
                isAvailableAsService: true,
                userModeration: { username: 'shika', displayName: 'Shika', role: 'VERIFIED' },
              },
              {
                showcaseID: 'sc-a2',
                title: 'Art 2',
                tags: ['chibi'],
                showcaseItems: [{ url: 'https://storage.vgen.co/uploads/a/2.webp' }],
                likeCount: 15,
                userModeration: { username: 'shika', displayName: 'Shika', role: 'VERIFIED' },
              },
            ],
          },
        };
      }
      return { status: 200, body: [] };
    });

    const client = createVGenClient({ transport });
    const shopPage = await client.shop.list();
    expect(shopPage.items[0]?.rating).toEqual({ average: 5, count: 1170 });

    const { product } = await client.shop.getProduct('Chaliz', 'lizmeta', 'prod-12345678');
    expect(product.rating).toEqual({ average: 5, count: 1170 });
    expect(product.termsSummary).toContain('Personal Use: Included');
    expect(product.termsSummary).toContain('Commercial Content (Streaming / Video): Available (add-on)');
    expect(product.termsSummary).toContain('Refund Policy');
    expect(product.licenses).toEqual([
      {
        key: 'personal',
        label: 'Personal',
        isEnabled: true,
        isExtraCost: false,
        percentIncrease: null,
        priceIncrease: null,
      },
      {
        key: 'commercialContent',
        label: 'Commercial: Content',
        isEnabled: true,
        isExtraCost: true,
        percentIncrease: null,
        priceIncrease: { amountMinor: 1000, currency: 'USD', isStartingAt: false },
      },
      {
        key: 'commercialMerchandising',
        label: 'Commercial: Merchandising',
        isEnabled: false,
        isExtraCost: false,
        percentIncrease: null,
        priceIncrease: null,
      },
    ]);

    const directory = await client.artists.listDirectory({ sort: 'trending' });
    expect(directory.items).toHaveLength(1);
    expect(directory.items[0]?.artist.handle).toBe('shika');
    expect(directory.items[0]?.totalLikes).toBe(25);
  });

  it('computes current discounted price and originalPrice from VGen discounts array', async () => {
    const now = Date.now();
    const pastStart = new Date(now - 7 * 86400_000).toISOString();
    const pastEnd = new Date(now - 2 * 86400_000).toISOString();
    const activeEnd = new Date(now + 10 * 86400_000).toISOString();
    const futureStart = new Date(now + 11 * 86400_000).toISOString();
    const futureEnd = new Date(now + 20 * 86400_000).toISOString();

    const transport = new RecordingTransport((req) => {
      if (req.url.includes('/shop/products/search')) {
        return {
          status: 200,
          body: {
            nextCursor: null,
            products: [
              {
                productID: 'prod-sale-50',
                productName: 'Customizable Model - 50% OFF',
                currency: 'GBP',
                basePrice: 10000,
                activeDiscountEndDate: activeEnd,
                discounts: [
                  {
                    discountID: 'd-expired',
                    status: 'PUBLISHED',
                    type: 'PERCENTAGE',
                    percentage: 0.2,
                    startDate: pastStart,
                    endDate: pastEnd,
                  },
                  {
                    discountID: 'd-active',
                    status: 'PUBLISHED',
                    type: 'PERCENTAGE',
                    percentage: 0.5,
                    startDate: pastStart,
                    endDate: activeEnd,
                  },
                  {
                    discountID: 'd-future',
                    status: 'PUBLISHED',
                    type: 'PERCENTAGE',
                    percentage: 0.75,
                    startDate: futureStart,
                    endDate: futureEnd,
                  },
                ],
                user: { username: 'suiika', displayName: 'suiika' },
              },
              {
                productID: 'prod-draft-only',
                productName: 'Draft Discount Only',
                currency: 'USD',
                basePrice: 3000,
                activeDiscountEndDate: null,
                discounts: [
                  {
                    discountID: 'd-draft',
                    status: 'DRAFT',
                    type: 'PERCENTAGE',
                    percentage: 0.4,
                    startDate: pastStart,
                    endDate: activeEnd,
                  },
                ],
                user: { username: 'creator2', displayName: 'Creator 2' },
              },
            ],
          },
        };
      }
      return { status: 200, body: [] };
    });

    const client = createVGenClient({ transport });
    const page = await client.shop.list();

    const onSale = page.items[0];
    expect(onSale?.isOnSale).toBe(true);
    expect(onSale?.discountPercent).toBe(50);
    expect(onSale?.price).toEqual({ amountMinor: 5000, currency: 'GBP', isStartingAt: false });
    expect(onSale?.originalPrice).toEqual({
      amountMinor: 10000,
      currency: 'GBP',
      isStartingAt: false,
    });

    const draftOnly = page.items[1];
    expect(draftOnly?.isOnSale).toBe(false);
    expect(draftOnly?.discountPercent).toBeNull();
    expect(draftOnly?.price).toEqual({ amountMinor: 3000, currency: 'USD', isStartingAt: false });
    expect(draftOnly?.originalPrice).toBeNull();

    const onSaleOnly = await client.shop.list({ onSale: true });
    expect(onSaleOnly.items).toHaveLength(1);
    expect(onSaleOnly.items[0]?.id).toBe('prod-sale-50');
  });

  it('automatically refreshes expired session via POST /user/session/refresh on 401 and retries', async () => {
    const sessionStore = new InMemorySessionStore(null, 'expired-jwt-token');
    let notifAttempts = 0;

    const transport = new RecordingTransport((req) => {
      if (req.url.includes('/user/session/refresh') && req.method === 'POST') {
        return {
          status: 200,
          body: { userID: 'usr-001', sessionExp: Math.floor(Date.now() / 1000) + 3600 },
        };
      }
      if (req.url.includes('/user/notifications/latest')) {
        notifAttempts += 1;
        if (notifAttempts === 1) {
          return { status: 401, body: { error: 'token expired' } };
        }
        return {
          status: 200,
          body: [
            {
              notificationID: 'n-after-refresh',
              activityCode: 156,
              isUnread: true,
              created: '2026-12-09T21:00:00.000Z',
              users: [{ username: 'sakanaito', displayName: 'riyu' }],
              product: {
                productID: 'p-1',
                productName: 'Party Penguin',
                galleryItems: [
                  {
                    url: 'https://storage.vgen.co/uploads/p1.gif',
                    dimensions: { width: 800, height: 800 },
                  },
                ],
              },
            },
          ],
        };
      }
      return { status: 404, body: {} };
    });

    const client = createVGenClient({ transport, sessionStore });
    const notifs = await client.account.getNotifications({ category: 'ALL' });

    expect(notifAttempts).toBe(2);
    expect(await sessionStore.getBearerToken()).toBeNull();
    expect(notifs).toHaveLength(1);
    expect(notifs[0]?.title).toBe('Party Penguin is now live!');
    expect(notifs[0]?.isRead).toBe(false);
    expect(notifs[0]?.previewImageWidth).toBe(800);
    expect(notifs[0]?.previewImageHeight).toBe(800);
  });

  it('supports VGen saved lists CRUD and adding/removing services & products', async () => {
    const sessionStore = new InMemorySessionStore('sid=abc', null);
    const transport = new RecordingTransport((req) => {
      if (req.url.includes('/service-lists/users/usr-001')) {
        return {
          status: 200,
          body: {
            serviceLists: [
              {
                serviceListID: 'list-pub',
                userID: 'usr-001',
                name: 'Dream Emotes',
                visibility: 'PUBLIC',
                services: [
                  {
                    serviceID: 'svc-1',
                    galleryItems: [{ url: 'https://storage.vgen.co/uploads/s1.webm', type: 'ANIMATED_IMAGE' }],
                  },
                ],
                products: [],
              },
              {
                serviceListID: 'list-priv',
                userID: 'usr-001',
                name: 'Secret Gifts',
                visibility: 'PRIVATE',
                services: [],
                products: [{ productID: 'prod-1', galleryItems: [{ url: 'https://storage.vgen.co/uploads/p1.webp' }] }],
              },
            ],
          },
        };
      }
      if (req.url.includes('/service-lists/list-pub/metadata')) {
        return { status: 200, body: { metadata: { totalCount: 3, artistsCount: 2 } } };
      }
      if (req.url.includes('/service-lists/list-priv/metadata')) {
        return { status: 200, body: { metadata: { totalCount: 1, artistsCount: 1 } } };
      }
      if (req.url.includes('/service-lists/list-pub/services') && req.method === 'GET') {
        return {
          status: 200,
          body: {
            services: [
              {
                serviceID: 'svc-1',
                serviceName: 'Animated Emotes',
                basePrice: 3500,
                currency: 'USD',
                status: 'OPEN',
                user: { username: 'shika', displayName: 'Shika' },
                galleryItems: [{ url: 'https://storage.vgen.co/uploads/s1.webm', type: 'ANIMATED_IMAGE' }],
              },
            ],
          },
        };
      }
      if (req.url.includes('/service-lists/list-pub/products') && req.method === 'GET') {
        return { status: 200, body: { products: [] } };
      }
      if (req.url.endsWith('/service-lists/list-pub') && req.method === 'GET') {
        return {
          status: 200,
          body: {
            serviceList: {
              serviceListID: 'list-pub',
              userID: 'usr-001',
              name: 'Dream Emotes',
              visibility: 'PUBLIC',
              services: [],
              products: [],
            },
          },
        };
      }
      if (req.url.includes('/service-lists/services/svc-1/service-list-ids')) {
        return { status: 200, body: { serviceListIDs: ['list-pub'] } };
      }
      if (req.url.endsWith('/service-lists') && req.method === 'POST') {
        const body = JSON.parse(req.body ?? '{}') as { name: string; visibility: 'PUBLIC' | 'PRIVATE' };
        return {
          status: 201,
          body: {
            serviceList: {
              serviceListID: 'list-new',
              userID: 'usr-001',
              name: body.name,
              visibility: body.visibility,
              services: [],
              products: [],
            },
          },
        };
      }
      if (req.url.endsWith('/service-lists/list-new') && req.method === 'PATCH') {
        const body = JSON.parse(req.body ?? '{}') as { name: string; visibility: 'PUBLIC' | 'PRIVATE' };
        return {
          status: 200,
          body: {
            serviceList: {
              serviceListID: 'list-new',
              userID: 'usr-001',
              name: body.name,
              visibility: body.visibility,
              services: [],
              products: [],
            },
          },
        };
      }
      if (req.url.includes('/service-lists/list-pub/services') && req.method === 'POST') {
        return { status: 201, body: { ok: true } };
      }
      if (req.url.includes('/service-lists/list-pub/services/svc-1') && req.method === 'DELETE') {
        return { status: 200, body: { ok: true } };
      }
      if (req.url.endsWith('/service-lists/list-new') && req.method === 'DELETE') {
        return { status: 200, body: { ok: true } };
      }
      return { status: 404, body: {} };
    });

    const client = createVGenClient({ transport, sessionStore });

    const lists = await client.account.getSavedLists('usr-001');
    expect(lists).toHaveLength(2);
    expect(lists[0]).toMatchObject({
      id: 'list-pub',
      name: 'Dream Emotes',
      visibility: 'PUBLIC',
      itemCount: 3,
      artistsCount: 2,
    });
    expect(lists[0]?.previewMedia[0]?.kind).toBe('video');
    expect(lists[1]).toMatchObject({
      id: 'list-priv',
      name: 'Secret Gifts',
      visibility: 'PRIVATE',
      itemCount: 1,
    });

    const items = await client.account.getSavedListItems('list-pub');
    expect(items.services).toHaveLength(1);
    expect(items.services[0]?.title).toBe('Animated Emotes');

    const listIds = await client.account.getListIdsForItem({ kind: 'service', itemId: 'svc-1' });
    expect(listIds).toEqual(['list-pub']);

    const created = await client.account.createSavedList({
      name: 'Live2D Wishlist',
      visibility: 'PRIVATE',
      serviceId: 'svc-1',
    });
    expect(created).toMatchObject({ id: 'list-new', name: 'Live2D Wishlist', visibility: 'PRIVATE' });

    const updated = await client.account.updateSavedList({
      listId: 'list-new',
      name: 'Live2D Public',
      visibility: 'PUBLIC',
    });
    expect(updated).toMatchObject({ name: 'Live2D Public', visibility: 'PUBLIC' });

    expect(
      await client.account.addItemToSavedList({ listId: 'list-pub', kind: 'service', itemId: 'svc-2' }),
    ).toBe(true);
    expect(
      await client.account.removeItemFromSavedList({ listId: 'list-pub', kind: 'service', itemId: 'svc-1' }),
    ).toBe(true);
    expect(await client.account.deleteSavedList('list-new')).toBe(true);
  });
});
