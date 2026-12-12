// Public seam of `@vgen/sdk` — UI modules must ONLY import from this barrel.

export {
  createVGenClient,
  type SearchQueryParams,
  type VGenClient,
  type VGenClientConfig,
} from './client';

export {
  COMMON_CURRENCIES,
  COMMISSION_CATEGORIES,
  POPULAR_DISCOVERY_TAGS,
  SHOP_CATEGORIES,
  type CategoryDefinition,
  type CurrencyOption,
} from './config/categories';

export { VGEN_HOSTS, VGEN_STREAM_PUBLIC_KEY } from './config/hosts';
export { stripLeadingAt, vgenUrls } from './config/routes';
export { isVideoMediaUrl } from './mappers/media';

export {
  formatMoney,
  isZeroDecimalCurrency,
  moneyFromMajor,
  moneyFromMinor,
  parsePriceText,
  type Money,
} from './core/currency';

export {
  isBotChallengeHtml,
  isVGenError,
  VGenError,
  type VGenErrorCode,
  type VGenErrorOptions,
} from './core/errors';

export {
  InMemorySessionStore,
  type AbortSignalLike,
  type HttpFileUpload,
  type HttpRequest,
  type HttpResponse,
  type HttpTransport,
  type SessionStore,
} from './core/transport';

export type {
  AuthSessionUser,
  NotificationCategory,
  NotificationFeedParams,
  NotificationInAppTarget,
  VGenCartSummary,
  VGenNotificationItem,
  VGenOrderSummary,
} from './endpoints/account';
export type {
  VGenListItemKind,
  VGenListVisibility,
  VGenSavedListItems,
  VGenSavedListSummary,
} from './endpoints/lists';
export {
  QUICK_REACTION_OPTIONS,
  resolveReactionEmoji,
  VGEN_REPORT_REASONS,
  type ConversationListMode,
  type ReactionOption,
  type VGenChatAttachment,
  type VGenChatMessage,
  type VGenConversationSummary,
  type VGenConversationThread,
  type VGenMessageReaction,
  type VGenOutgoingAttachment,
  type VGenQuotedMessage,
  type VGenReportReasonCode,
  type VGenReportReasonOption,
  type VGenUploadedAttachment,
  type VGenUserBlockStatus,
} from './endpoints/messages';
export type { ArtistDirectoryParams } from './endpoints/artists';
export type { CatalogueSort, CommissionFilterParams } from './endpoints/commissions';
export type {
  FeedSort,
  SearchAutocompleteResult,
  ShowcaseFeedParams,
} from './endpoints/discoverability';
export type { ShopFilterParams } from './endpoints/shop';

export type {
  ArtistBadge,
  ArtistDirectoryCard,
  ArtistProfile,
  ArtistReview,
  ArtistSocialLink,
  ArtistSummary,
  AvailabilityStatus,
  CursorPage,
  HomeSnapshot,
  LicenseOption,
  MediaAsset,
  MediaKind,
  ProductCard,
  ProductDetail,
  RatingSummary,
  SearchResults,
  ServiceCard,
  ServiceDetail,
  ServiceTierOption,
  ShowcaseCard,
  ShowcaseDetail,
  WorkQueueItem,
} from './schemas/common';
