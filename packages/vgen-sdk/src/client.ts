import { VGEN_HOSTS } from './config/hosts';
import { vgenUrls } from './config/routes';
import { isZeroDecimalCurrency, moneyFromMinor, type Money } from './core/currency';
import {
  ResilientTransport,
  type AbortSignalLike,
  type HttpTransport,
  type SessionStore,
} from './core/transport';
import {
  fetchActiveOrders,
  fetchCurrentSession,
  fetchMyCarts,
  fetchNotifications,
  markNotificationsRead,
  type AuthSessionUser,
  type NotificationFeedParams,
  type VGenCartSummary,
  type VGenNotificationItem,
  type VGenOrderSummary,
} from './endpoints/account';
import {
  addItemToSavedList,
  createSavedList,
  deleteSavedList,
  fetchListIdsForItem,
  fetchSavedListItems,
  fetchUserSavedLists,
  removeItemFromSavedList,
  updateSavedList,
  type VGenListItemKind,
  type VGenListVisibility,
  type VGenSavedListItems,
  type VGenSavedListSummary,
} from './endpoints/lists';
import {
  addMessageReaction,
  fetchConversationThread,
  fetchStreamConversations,
  fetchUserBlockStatus,
  markConversationRead,
  removeMessageReaction,
  reportChatUser,
  sendConversationMessage,
  setConversationArchived,
  setConversationPinned,
  setMessagePinned,
  setUserBlocked,
  StreamSessionCache,
  uploadConversationAttachment,
  type ConversationListMode,
  type VGenChatMessage,
  type VGenConversationSummary,
  type VGenConversationThread,
  type VGenOutgoingAttachment,
  type VGenReportReasonCode,
  type VGenUploadedAttachment,
  type VGenUserBlockStatus,
} from './endpoints/messages';
import {
  fetchArtistDirectory,
  type ArtistDirectoryParams,
} from './endpoints/artists';
import {
  searchCommissionServices,
  type CommissionFilterParams,
} from './endpoints/commissions';
import {
  fetchExchangeRates,
  fetchProductReviews,
  fetchSearchAutocomplete,
  fetchServicePolicy,
  fetchServiceRequestFormLicenses,
  fetchServiceReviews,
  fetchShowcaseFeed,
  fetchUserById,
  fetchUserShowcases,
  type SearchAutocompleteResult,
  type ShowcaseFeedParams,
} from './endpoints/discoverability';
import { searchShopProducts, type ShopFilterParams } from './endpoints/shop';
import { mapArtistSummary } from './mappers/entities';
import { slateToPlainText } from './mappers/slate';
import type {
  ArtistDirectoryCard,
  ArtistProfile,
  ArtistReview,
  CursorPage,
  HomeSnapshot,
  ProductCard,
  ProductDetail,
  SearchResults,
  ServiceCard,
  ServiceDetail,
  ShowcaseCard,
  ShowcaseDetail,
} from './schemas/common';
import {
  parseArtistPageHtml,
  parseHomePageHtml,
  parseProductPageHtml,
  parseServicePageHtml,
  parseShowcasePageHtml,
} from './scrapers/pages';

export interface VGenClientConfig {
  readonly transport: HttpTransport;
  readonly sessionStore?: SessionStore;
  readonly maxConcurrent?: number;
  readonly maxRetries?: number;
}

export interface SearchQueryParams {
  readonly query: string;
  readonly signal?: AbortSignalLike;
}

export interface VGenClient {
  readonly discovery: {
    getHomeSnapshot(signal?: AbortSignalLike): Promise<HomeSnapshot>;
    getShowcaseFeed(params?: ShowcaseFeedParams): Promise<CursorPage<ShowcaseCard>>;
  };
  readonly commissions: {
    list(params?: CommissionFilterParams): Promise<CursorPage<ServiceCard>>;
    getService(
      handle: string,
      slug: string,
      id: string,
      signal?: AbortSignalLike,
    ): Promise<{ readonly service: ServiceDetail; readonly reviews: readonly ArtistReview[] }>;
  };
  readonly shop: {
    list(params?: ShopFilterParams): Promise<CursorPage<ProductCard>>;
    getProduct(
      handle: string,
      slug: string,
      id: string,
      signal?: AbortSignalLike,
    ): Promise<{ readonly product: ProductDetail; readonly reviews: readonly ArtistReview[] }>;
  };
  readonly artists: {
    getProfile(handle: string, signal?: AbortSignalLike): Promise<ArtistProfile>;
    listDirectory(params?: ArtistDirectoryParams): Promise<CursorPage<ArtistDirectoryCard>>;
  };
  readonly showcases: {
    getDetail(
      handle: string,
      slug: string,
      id: string,
      signal?: AbortSignalLike,
    ): Promise<ShowcaseDetail>;
  };
  readonly search: {
    autocomplete(query: string, signal?: AbortSignalLike): Promise<SearchAutocompleteResult>;
    query(params: SearchQueryParams): Promise<SearchResults>;
  };
  readonly rates: {
    getExchangeRates(signal?: AbortSignalLike): Promise<Record<string, number>>;
    convertMoney(
      money: Money | null | undefined,
      targetCurrency: string,
      rates: Record<string, number>,
    ): Money | null;
  };
  readonly account: {
    getSession(signal?: AbortSignalLike): Promise<AuthSessionUser | null>;
    getMyCarts(signal?: AbortSignalLike): Promise<VGenCartSummary>;
    getSavedLists(userId: string, signal?: AbortSignalLike): Promise<readonly VGenSavedListSummary[]>;
    getSavedListItems(
      listId: string,
      options?: {
        readonly limit?: number;
        readonly servicesCursor?: string | null;
        readonly productsCursor?: string | null;
        readonly signal?: AbortSignalLike;
      },
    ): Promise<VGenSavedListItems>;
    getListIdsForItem(params: {
      readonly kind: VGenListItemKind;
      readonly itemId: string;
      readonly signal?: AbortSignalLike;
    }): Promise<readonly string[]>;
    createSavedList(params: {
      readonly name: string;
      readonly visibility: VGenListVisibility;
      readonly serviceId?: string | null;
      readonly productId?: string | null;
      readonly signal?: AbortSignalLike;
    }): Promise<VGenSavedListSummary>;
    updateSavedList(params: {
      readonly listId: string;
      readonly name: string;
      readonly visibility: VGenListVisibility;
      readonly signal?: AbortSignalLike;
    }): Promise<VGenSavedListSummary | null>;
    deleteSavedList(listId: string, signal?: AbortSignalLike): Promise<boolean>;
    addItemToSavedList(params: {
      readonly listId: string;
      readonly kind: VGenListItemKind;
      readonly itemId: string;
      readonly signal?: AbortSignalLike;
    }): Promise<boolean>;
    removeItemFromSavedList(params: {
      readonly listId: string;
      readonly kind: VGenListItemKind;
      readonly itemId: string;
      readonly signal?: AbortSignalLike;
    }): Promise<boolean>;
    getNotifications(
      params?: NotificationFeedParams | AbortSignalLike,
    ): Promise<readonly VGenNotificationItem[]>;
    markNotificationsRead(options: {
      readonly markAll?: boolean;
      readonly notificationIds?: readonly string[];
      readonly signal?: AbortSignalLike;
    }): Promise<boolean>;
    getConversations(options?: {
      readonly limit?: number;
      readonly mode?: ConversationListMode;
      readonly includeArchived?: boolean;
      readonly signal?: AbortSignalLike;
    }): Promise<readonly VGenConversationSummary[]>;
    getConversationThread(params: {
      readonly channelType: string;
      readonly channelId: string;
      readonly limit?: number;
      readonly beforeMessageId?: string | null;
      readonly signal?: AbortSignalLike;
    }): Promise<VGenConversationThread>;
    uploadMessageAttachment(params: {
      readonly channelType: string;
      readonly channelId: string;
      readonly kind: 'image' | 'file';
      readonly uri: string;
      readonly fileName: string;
      readonly mimeType: string;
      readonly fileSize?: number | null;
      readonly signal?: AbortSignalLike;
    }): Promise<VGenUploadedAttachment>;
    sendMessage(params: {
      readonly channelType: string;
      readonly channelId: string;
      readonly text?: string;
      readonly attachments?: readonly VGenOutgoingAttachment[];
      readonly quotedMessageId?: string | null;
      readonly signal?: AbortSignalLike;
    }): Promise<VGenChatMessage>;
    addMessageReaction(params: {
      readonly messageId: string;
      readonly reactionType: string;
      readonly signal?: AbortSignalLike;
    }): Promise<VGenChatMessage | null>;
    removeMessageReaction(params: {
      readonly messageId: string;
      readonly reactionType: string;
      readonly signal?: AbortSignalLike;
    }): Promise<VGenChatMessage | null>;
    setMessagePinned(params: {
      readonly messageId: string;
      readonly pinned: boolean;
      readonly signal?: AbortSignalLike;
    }): Promise<VGenChatMessage | null>;
    setConversationPinned(params: {
      readonly channelType: string;
      readonly channelId: string;
      readonly pinned: boolean;
      readonly signal?: AbortSignalLike;
    }): Promise<boolean>;
    setConversationArchived(params: {
      readonly channelType: string;
      readonly channelId: string;
      readonly archived: boolean;
      readonly signal?: AbortSignalLike;
    }): Promise<boolean>;
    getUserBlockStatus(targetUserId: string, signal?: AbortSignalLike): Promise<VGenUserBlockStatus>;
    setUserBlocked(params: {
      readonly targetUserId: string;
      readonly blocked: boolean;
      readonly signal?: AbortSignalLike;
    }): Promise<boolean>;
    reportUser(params: {
      readonly targetUserId: string;
      readonly reason: VGenReportReasonCode;
      readonly details?: string;
      readonly signal?: AbortSignalLike;
    }): Promise<boolean>;
    markConversationRead(params: {
      readonly channelType: string;
      readonly channelId: string;
      readonly signal?: AbortSignalLike;
    }): Promise<boolean>;
    clearMessagingCache(): void;
    getActiveOrders(signal?: AbortSignalLike): Promise<readonly VGenOrderSummary[]>;
  };
  readonly urls: typeof vgenUrls;
}

export function createVGenClient(config: VGenClientConfig): VGenClient {
  const transport = new ResilientTransport({
    transport: config.transport,
    sessionStore: config.sessionStore,
    maxConcurrent: config.maxConcurrent ?? 4,
    maxRetries: config.maxRetries ?? 2,
  });

  let cachedRates: Record<string, number> | null = null;
  const streamSessionCache = new StreamSessionCache();

  return {
    discovery: {
      async getHomeSnapshot(signal?: AbortSignalLike): Promise<HomeSnapshot> {
        const [htmlResult, feedResult] = await Promise.allSettled([
          transport.requestHtml(VGEN_HOSTS.web, {
            canonicalUrl: vgenUrls.home(),
            signal,
          }),
          fetchShowcaseFeed(transport, {
            sort: 'trending',
            showOnlyCommissions: false,
            showOnlyVerified: true,
            signal,
          }),
        ]);

        const parsedHome: HomeSnapshot =
          htmlResult.status === 'fulfilled'
            ? parseHomePageHtml(htmlResult.value)
            : {
                featuredServices: [],
                featuredProducts: [],
                initialShowcases: [],
                source: 'api',
              };

        const apiShowcases =
          feedResult.status === 'fulfilled' ? feedResult.value.items : [];

        if (htmlResult.status === 'rejected' && feedResult.status === 'rejected') {
          throw feedResult.reason;
        }

        return {
          featuredServices: parsedHome.featuredServices,
          featuredProducts: parsedHome.featuredProducts,
          initialShowcases:
            apiShowcases.length > 0 ? apiShowcases : parsedHome.initialShowcases,
          source: apiShowcases.length > 0 ? 'api' : parsedHome.source,
        };
      },

      getShowcaseFeed(params?: ShowcaseFeedParams): Promise<CursorPage<ShowcaseCard>> {
        return fetchShowcaseFeed(transport, params);
      },
    },

    commissions: {
      list(params?: CommissionFilterParams): Promise<CursorPage<ServiceCard>> {
        return searchCommissionServices(transport, params);
      },

      async getService(
        handle: string,
        slug: string,
        id: string,
        signal?: AbortSignalLike,
      ): Promise<{ readonly service: ServiceDetail; readonly reviews: readonly ArtistReview[] }> {
        const canonicalUrl = vgenUrls.canonicalService(handle, slug, id);
        const [html, reviewsResult] = await Promise.all([
          transport.requestHtml(canonicalUrl, { canonicalUrl, signal }),
          fetchServiceReviews(transport, id, { limit: 12, signal }).catch(() => [] as ArtistReview[]),
        ]);

        const parsed = parseServicePageHtml(html, handle, slug, id);
        let detail = parsed.detail;

        const enrichTasks: Promise<void>[] = [];
        if (parsed.policyId && !detail.termsSummary) {
          enrichTasks.push(
            fetchServicePolicy(transport, parsed.policyId, signal)
              .then((policy) => {
                if (policy?.text) {
                  detail = {
                    ...detail,
                    termsSummary: slateToPlainText(policy.text),
                  };
                }
              })
              .catch(() => {}),
          );
        }
        if (parsed.requestFormId) {
          enrichTasks.push(
            fetchServiceRequestFormLicenses(
              transport,
              parsed.requestFormId,
              detail.price?.currency ?? 'USD',
              signal,
            )
              .then((formLicenses) => {
                if (formLicenses.length > 0) {
                  detail = { ...detail, licenses: formLicenses };
                }
              })
              .catch(() => {}),
          );
        }
        if (parsed.userId && (!detail.artist.avatarUrl || detail.artist.handle === handle)) {
          enrichTasks.push(
            fetchUserById(transport, parsed.userId, signal)
              .then((userObj) => {
                if (userObj) {
                  detail = { ...detail, artist: mapArtistSummary(userObj) };
                }
              })
              .catch(() => {}),
          );
        }

        if (enrichTasks.length > 0) {
          await Promise.all(enrichTasks);
        }

        return {
          service: detail,
          reviews: reviewsResult,
        };
      },
    },

    shop: {
      list(params?: ShopFilterParams): Promise<CursorPage<ProductCard>> {
        return searchShopProducts(transport, params);
      },

      async getProduct(
        handle: string,
        slug: string,
        id: string,
        signal?: AbortSignalLike,
      ): Promise<{ readonly product: ProductDetail; readonly reviews: readonly ArtistReview[] }> {
        const canonicalUrl = vgenUrls.canonicalProduct(handle, slug, id);
        const html = await transport.requestHtml(canonicalUrl, { canonicalUrl, signal });
        const parsed = parseProductPageHtml(html, handle, slug, id);
        let detail = parsed.detail;
        let reviews: ArtistReview[] = [];

        if (parsed.userId) {
          const [revRes, userRes] = await Promise.allSettled([
            fetchProductReviews(transport, parsed.userId, id, { limit: 12, signal }),
            fetchUserById(transport, parsed.userId, signal),
          ]);
          if (revRes.status === 'fulfilled') {
            reviews = revRes.value;
          }
          if (userRes.status === 'fulfilled' && userRes.value) {
            detail = { ...detail, seller: mapArtistSummary(userRes.value) };
          }
        }

        return { product: detail, reviews };
      },
    },

    artists: {
      async getProfile(handle: string, signal?: AbortSignalLike): Promise<ArtistProfile> {
        const canonicalUrl = vgenUrls.canonicalArtist(handle);
        const html = await transport.requestHtml(canonicalUrl, { canonicalUrl, signal });
        const parsed = parseArtistPageHtml(html, handle);
        let profile = parsed.profile;

        if (parsed.userId) {
          const [showcasesRes, userRes] = await Promise.allSettled([
            profile.showcases.length === 0
              ? fetchUserShowcases(transport, parsed.userId, { limit: 24, signal })
              : Promise.resolve(profile.showcases),
            fetchUserById(transport, parsed.userId, signal),
          ]);

          if (showcasesRes.status === 'fulfilled' && showcasesRes.value.length > 0) {
            profile = { ...profile, showcases: showcasesRes.value };
          }
          if (userRes.status === 'fulfilled' && userRes.value) {
            const enriched = mapArtistSummary(userRes.value);
            profile = {
              ...profile,
              displayName: enriched.displayName || profile.displayName,
              avatarUrl: enriched.avatarUrl ?? profile.avatarUrl,
              badges: enriched.badges.length > 0 ? enriched.badges : profile.badges,
              isVerified: enriched.isVerified || profile.isVerified,
              isStarSeller: enriched.isStarSeller || profile.isStarSeller,
              isStudio: enriched.isStudio || profile.isStudio,
            };
          }
        }

        return profile;
      },

      listDirectory(params?: ArtistDirectoryParams): Promise<CursorPage<ArtistDirectoryCard>> {
        return fetchArtistDirectory(transport, params);
      },
    },

    showcases: {
      async getDetail(
        handle: string,
        slug: string,
        id: string,
        signal?: AbortSignalLike,
      ): Promise<ShowcaseDetail> {
        const canonicalUrl = vgenUrls.canonicalShowcase(handle, slug, id);
        const html = await transport.requestHtml(canonicalUrl, { canonicalUrl, signal });
        const parsed = parseShowcasePageHtml(html, handle, slug, id);
        let detail = parsed.detail;

        if (parsed.userId && !detail.artist.avatarUrl) {
          const userObj = await fetchUserById(transport, parsed.userId, signal).catch(() => null);
          if (userObj) {
            detail = { ...detail, artist: mapArtistSummary(userObj) };
          }
        }

        return detail;
      },
    },

    search: {
      autocomplete(query: string, signal?: AbortSignalLike): Promise<SearchAutocompleteResult> {
        return fetchSearchAutocomplete(transport, query, signal);
      },

      async query({ query, signal }: SearchQueryParams): Promise<SearchResults> {
        const trimmed = query.trim();
        if (!trimmed) {
          return {
            query: '',
            services: [],
            products: [],
            artists: [],
            showcases: [],
            source: 'api',
          };
        }

        const [autoRes, servicesRes, productsRes, showcasesRes] = await Promise.allSettled([
          fetchSearchAutocomplete(transport, trimmed, signal),
          searchCommissionServices(transport, { query: trimmed, limit: 16, signal }),
          searchShopProducts(transport, { query: trimmed, limit: 16, signal }),
          fetchShowcaseFeed(transport, {
            sort: 'latest',
            tag: trimmed.toLowerCase(),
            showOnlyVerified: false,
            signal,
          }),
        ]);

        return {
          query: trimmed,
          artists: autoRes.status === 'fulfilled' ? autoRes.value.users : [],
          services: servicesRes.status === 'fulfilled' ? servicesRes.value.items : [],
          products: productsRes.status === 'fulfilled' ? productsRes.value.items : [],
          showcases: showcasesRes.status === 'fulfilled' ? showcasesRes.value.items : [],
          source: 'api',
        };
      },
    },

    rates: {
      async getExchangeRates(signal?: AbortSignalLike): Promise<Record<string, number>> {
        if (cachedRates && Object.keys(cachedRates).length > 0) {
          return cachedRates;
        }
        const fresh = await fetchExchangeRates(transport, signal);
        if (Object.keys(fresh).length > 0) {
          cachedRates = fresh;
        }
        return fresh;
      },

      convertMoney(
        money: Money | null | undefined,
        targetCurrency: string,
        rates: Record<string, number>,
      ): Money | null {
        if (!money) return null;
        const fromCode = money.currency.toUpperCase();
        const toCode = targetCurrency.toUpperCase();
        if (fromCode === toCode) return money;

        const fromRate = fromCode === 'USD' ? 1 : rates[fromCode];
        const toRate = toCode === 'USD' ? 1 : rates[toCode];
        if (!fromRate || !toRate) return money;

        const fromMajor = isZeroDecimalCurrency(fromCode)
          ? money.amountMinor
          : money.amountMinor / 100;
        const usdMajor = fromMajor / fromRate;
        const convertedMajor = usdMajor * toRate;
        const toMultiplier = isZeroDecimalCurrency(toCode) ? 1 : 100;

        return moneyFromMinor(
          Math.round(convertedMajor * toMultiplier),
          toCode,
          money.isStartingAt,
        );
      },
    },

    account: {
      getSession(signal?: AbortSignalLike): Promise<AuthSessionUser | null> {
        return fetchCurrentSession(transport, signal);
      },
      getMyCarts(signal?: AbortSignalLike): Promise<VGenCartSummary> {
        return fetchMyCarts(transport, signal);
      },
      getSavedLists(
        userId: string,
        signal?: AbortSignalLike,
      ): Promise<readonly VGenSavedListSummary[]> {
        return fetchUserSavedLists(transport, userId, signal);
      },
      getSavedListItems(
        listId: string,
        options?: {
          readonly limit?: number;
          readonly servicesCursor?: string | null;
          readonly productsCursor?: string | null;
          readonly signal?: AbortSignalLike;
        },
      ): Promise<VGenSavedListItems> {
        return fetchSavedListItems(transport, listId, options);
      },
      getListIdsForItem(params: {
        readonly kind: VGenListItemKind;
        readonly itemId: string;
        readonly signal?: AbortSignalLike;
      }): Promise<readonly string[]> {
        return fetchListIdsForItem(transport, params);
      },
      createSavedList(params: {
        readonly name: string;
        readonly visibility: VGenListVisibility;
        readonly serviceId?: string | null;
        readonly productId?: string | null;
        readonly signal?: AbortSignalLike;
      }): Promise<VGenSavedListSummary> {
        return createSavedList(transport, params);
      },
      updateSavedList(params: {
        readonly listId: string;
        readonly name: string;
        readonly visibility: VGenListVisibility;
        readonly signal?: AbortSignalLike;
      }): Promise<VGenSavedListSummary | null> {
        return updateSavedList(transport, params);
      },
      deleteSavedList(listId: string, signal?: AbortSignalLike): Promise<boolean> {
        return deleteSavedList(transport, listId, signal);
      },
      addItemToSavedList(params: {
        readonly listId: string;
        readonly kind: VGenListItemKind;
        readonly itemId: string;
        readonly signal?: AbortSignalLike;
      }): Promise<boolean> {
        return addItemToSavedList(transport, params);
      },
      removeItemFromSavedList(params: {
        readonly listId: string;
        readonly kind: VGenListItemKind;
        readonly itemId: string;
        readonly signal?: AbortSignalLike;
      }): Promise<boolean> {
        return removeItemFromSavedList(transport, params);
      },
      getNotifications(
        params?: NotificationFeedParams | AbortSignalLike,
      ): Promise<readonly VGenNotificationItem[]> {
        return fetchNotifications(transport, params);
      },
      markNotificationsRead(options: {
        readonly markAll?: boolean;
        readonly notificationIds?: readonly string[];
        readonly signal?: AbortSignalLike;
      }): Promise<boolean> {
        return markNotificationsRead(transport, options);
      },
      getConversations(options?: {
        readonly limit?: number;
        readonly mode?: ConversationListMode;
        readonly includeArchived?: boolean;
        readonly signal?: AbortSignalLike;
      }): Promise<readonly VGenConversationSummary[]> {
        return fetchStreamConversations(transport, streamSessionCache, options);
      },
      getConversationThread(params: {
        readonly channelType: string;
        readonly channelId: string;
        readonly limit?: number;
        readonly beforeMessageId?: string | null;
        readonly signal?: AbortSignalLike;
      }): Promise<VGenConversationThread> {
        return fetchConversationThread(transport, streamSessionCache, params);
      },
      uploadMessageAttachment(params: {
        readonly channelType: string;
        readonly channelId: string;
        readonly kind: 'image' | 'file';
        readonly uri: string;
        readonly fileName: string;
        readonly mimeType: string;
        readonly fileSize?: number | null;
        readonly signal?: AbortSignalLike;
      }): Promise<VGenUploadedAttachment> {
        return uploadConversationAttachment(transport, streamSessionCache, params);
      },
      sendMessage(params: {
        readonly channelType: string;
        readonly channelId: string;
        readonly text?: string;
        readonly attachments?: readonly VGenOutgoingAttachment[];
        readonly quotedMessageId?: string | null;
        readonly signal?: AbortSignalLike;
      }): Promise<VGenChatMessage> {
        return sendConversationMessage(transport, streamSessionCache, params);
      },
      addMessageReaction(params: {
        readonly messageId: string;
        readonly reactionType: string;
        readonly signal?: AbortSignalLike;
      }): Promise<VGenChatMessage | null> {
        return addMessageReaction(transport, streamSessionCache, params);
      },
      removeMessageReaction(params: {
        readonly messageId: string;
        readonly reactionType: string;
        readonly signal?: AbortSignalLike;
      }): Promise<VGenChatMessage | null> {
        return removeMessageReaction(transport, streamSessionCache, params);
      },
      setMessagePinned(params: {
        readonly messageId: string;
        readonly pinned: boolean;
        readonly signal?: AbortSignalLike;
      }): Promise<VGenChatMessage | null> {
        return setMessagePinned(transport, streamSessionCache, params);
      },
      setConversationPinned(params: {
        readonly channelType: string;
        readonly channelId: string;
        readonly pinned: boolean;
        readonly signal?: AbortSignalLike;
      }): Promise<boolean> {
        return setConversationPinned(transport, streamSessionCache, params);
      },
      setConversationArchived(params: {
        readonly channelType: string;
        readonly channelId: string;
        readonly archived: boolean;
        readonly signal?: AbortSignalLike;
      }): Promise<boolean> {
        return setConversationArchived(transport, streamSessionCache, params);
      },
      getUserBlockStatus(
        targetUserId: string,
        signal?: AbortSignalLike,
      ): Promise<VGenUserBlockStatus> {
        return fetchUserBlockStatus(transport, targetUserId, signal);
      },
      setUserBlocked(params: {
        readonly targetUserId: string;
        readonly blocked: boolean;
        readonly signal?: AbortSignalLike;
      }): Promise<boolean> {
        return setUserBlocked(transport, streamSessionCache, params);
      },
      reportUser(params: {
        readonly targetUserId: string;
        readonly reason: VGenReportReasonCode;
        readonly details?: string;
        readonly signal?: AbortSignalLike;
      }): Promise<boolean> {
        return reportChatUser(transport, streamSessionCache, params);
      },
      markConversationRead(params: {
        readonly channelType: string;
        readonly channelId: string;
        readonly signal?: AbortSignalLike;
      }): Promise<boolean> {
        return markConversationRead(transport, streamSessionCache, params);
      },
      clearMessagingCache(): void {
        streamSessionCache.clear();
      },
      getActiveOrders(signal?: AbortSignalLike): Promise<readonly VGenOrderSummary[]> {
        return fetchActiveOrders(transport, signal);
      },
    },

    urls: vgenUrls,
  };
}
