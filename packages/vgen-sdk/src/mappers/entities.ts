import { vgenUrls } from '../config/routes';
import { moneyFromMinor, type Money } from '../core/currency';
import type {
  ArtistBadge,
  ArtistReview,
  ArtistSummary,
  AvailabilityStatus,
  MediaAsset,
  ProductCard,
  RatingSummary,
  ServiceCard,
  ShowcaseCard,
} from '../schemas/common';
import { resolveVGenMediaUrl, toMediaAsset } from './media';

type UnknownRecord = Record<string, unknown>;

function asRecord(val: unknown): UnknownRecord | null {
  return val !== null && typeof val === 'object' && !Array.isArray(val)
    ? (val as UnknownRecord)
    : null;
}

function asString(val: unknown): string | null {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
}

function asNumber(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function asBool(val: unknown): boolean {
  return val === true;
}

export function slugify(input: string): string {
  const slug = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return slug || 'item';
}

export function parseAvailability(raw: unknown): AvailabilityStatus {
  if (typeof raw === 'string') {
    const upper = raw.toUpperCase();
    if (upper.includes('OPEN')) return 'OPEN';
    if (upper.includes('WAIT')) return 'WAITLIST';
    if (upper.includes('CLOSE') || upper.includes('UNAVAILABLE')) return 'CLOSED';
    return 'UNKNOWN';
  }

  const obj = asRecord(raw);
  if (!obj) return 'UNKNOWN';

  const status = asString(obj.status) ?? asString(obj.serviceStatus) ?? asString(obj.type);
  if (status) {
    return parseAvailability(status);
  }

  const slots = asRecord(obj.slots);
  if (slots) {
    const remaining = asNumber(slots.totalRemaining);
    const type = asString(slots.type)?.toUpperCase();
    if (type === 'WAITLIST') return 'WAITLIST';
    if (remaining !== null) {
      return remaining > 0 ? 'OPEN' : 'WAITLIST';
    }
  }

  return 'UNKNOWN';
}

export function extractBadges(rawUser: UnknownRecord | null): ArtistBadge[] {
  if (!rawUser) return [];
  const badges = new Set<ArtistBadge>();
  const moderation = asRecord(rawUser.moderation);
  const role = (asString(moderation?.role) ?? asString(rawUser.role) ?? '').toUpperCase();
  const accountType = (
    asString(moderation?.accountType) ??
    asString(rawUser.accountType) ??
    ''
  ).toUpperCase();

  if (role === 'VERIFIED' || role === 'AFFILIATE' || role === 'PARTNER' || asBool(rawUser.isVerified)) {
    badges.add('VERIFIED');
  }
  if (accountType === 'GROUP' || accountType === 'STUDIO' || asBool(rawUser.isStudio)) {
    badges.add('STUDIO');
  }
  if (role === 'STAFF' || role === 'ADMIN') {
    badges.add('STAFF');
  }

  const rawBadges = asRecord(rawUser.badges);
  if (rawBadges) {
    for (const [key, val] of Object.entries(rawBadges)) {
      if (!val) continue;
      const lower = key.toLowerCase();
      if (lower.includes('star')) badges.add('STAR_SELLER');
      if (lower.includes('verified')) badges.add('VERIFIED');
      if (lower.includes('studio') || lower.includes('group')) badges.add('STUDIO');
      if (lower.includes('early')) badges.add('EARLY_BIRD');
      if (lower.includes('beta')) badges.add('BETA');
      if (lower.includes('100k') || lower.includes('top')) badges.add('TOP_SELLER');
    }
  }

  return Array.from(badges);
}

export function mapArtistSummary(
  rawUser: unknown,
  fallbackModeration?: unknown,
): ArtistSummary {
  const user = asRecord(rawUser) ?? {};
  const mod = asRecord(fallbackModeration) ?? asRecord(user.moderation) ?? {};

  const handle =
    asString(user.username) ??
    asString(mod.username) ??
    asString(user.handle) ??
    asString(user.userID) ??
    'unknown';
  const displayName =
    asString(user.displayName) ?? asString(mod.displayName) ?? handle;
  const avatarUrl = resolveVGenMediaUrl(
    asString(user.avatarURL) ?? asString(user.avatarUrl) ?? asString(user.avatar),
  );
  const badges = extractBadges({ ...mod, ...user, moderation: mod });

  return {
    handle,
    displayName,
    avatarUrl,
    badges,
    isVerified: badges.includes('VERIFIED'),
    isStarSeller: badges.includes('STAR_SELLER'),
    isStudio: badges.includes('STUDIO'),
    availability: parseAvailability(user.serviceStatus ?? user.availability),
  };
}

export function mapRatingSummary(raw: unknown): RatingSummary | null {
  const stats = asRecord(raw);
  if (!stats) return null;
  const average = asNumber(stats.averageRating) ?? asNumber(stats.average) ?? asNumber(stats.rating);
  const count = asNumber(stats.totalReviews) ?? asNumber(stats.count) ?? 0;
  if (average === null || (average === 0 && count === 0)) return null;
  return {
    average: Math.round(average * 10) / 10,
    count,
  };
}

function extractDominantColor(palette: unknown): string | undefined {
  if (!Array.isArray(palette) || palette.length === 0) return undefined;
  const first = palette[0];
  if (!Array.isArray(first) || first.length < 3) return undefined;
  const [r, g, b] = first;
  if (
    typeof r === 'number' &&
    typeof g === 'number' &&
    typeof b === 'number' &&
    Number.isFinite(r) &&
    Number.isFinite(g) &&
    Number.isFinite(b)
  ) {
    return `rgb(${Math.max(0, Math.min(255, Math.round(r)))}, ${Math.max(0, Math.min(255, Math.round(g)))}, ${Math.max(0, Math.min(255, Math.round(b)))})`;
  }
  return undefined;
}

export function extractMediaList(raw: unknown, isMature = false, alt?: string): MediaAsset[] {
  if (!Array.isArray(raw)) return [];
  const assets: MediaAsset[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      const asset = toMediaAsset(item, { isMature, alt });
      if (asset) assets.push(asset);
      continue;
    }
    const rec = asRecord(item);
    if (!rec) continue;
    const url =
      asString(rec.url) ??
      asString(rec.src) ??
      asString(rec.imageURL) ??
      asString(rec.mediaURL) ??
      asString(rec.thumbnailURL);
    const dims = asRecord(rec.dimensions);
    const asset = toMediaAsset(url, {
      alt: asString(rec.alt) ?? alt,
      width: asNumber(dims?.width) ?? asNumber(rec.width) ?? undefined,
      height: asNumber(dims?.height) ?? asNumber(rec.height) ?? undefined,
      thumbnailUrl: asString(rec.thumbnailURL) ?? asString(rec.posterURL),
      mediaType: asString(rec.type) ?? asString(rec.mediaType),
      dominantColor: extractDominantColor(rec.colourPalette ?? rec.colorPalette),
      isMature,
    });
    if (asset) assets.push(asset);
  }
  return assets;
}

export function mapShowcaseCard(raw: unknown): ShowcaseCard | null {
  const rec = asRecord(raw);
  if (!rec) return null;

  const id = asString(rec.showcaseID) ?? asString(rec.id) ?? asString(rec._id);
  if (!id) return null;

  const artist = mapArtistSummary(rec.user, rec.userModeration);
  const title = asString(rec.title) ?? 'Artwork';
  const slug = asString(rec.slug) ?? slugify(title);
  const isMature = asBool(rec.containsMatureContent) || asBool(rec.isMature);

  const items = extractMediaList(rec.showcaseItems ?? rec.galleryItems ?? rec.media, isMature, title);
  const primaryMedia =
    items[0] ??
    toMediaAsset(asString(rec.thumbnailURL) ?? asString(rec.imageURL), { isMature, alt: title });

  if (!primaryMedia) return null;

  const tags = Array.isArray(rec.tags)
    ? rec.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
    : [];

  const linkedServiceId = asString(rec.linkedServiceID);
  const availability = rec.serviceStatus
    ? parseAvailability(rec.serviceStatus)
    : asBool(rec.isAvailableAsService)
      ? 'OPEN'
      : 'UNKNOWN';

  return {
    id,
    slug,
    title,
    artist,
    media: primaryMedia,
    availability,
    slotCount: items.length > 1 ? items.length : undefined,
    likeCount: asNumber(rec.likeCount) ?? 0,
    isMature,
    tags,
    canonicalUrl: vgenUrls.canonicalShowcase(artist.handle, slug, id),
    linkedServiceUrl:
      linkedServiceId && artist.handle !== 'unknown'
        ? vgenUrls.canonicalService(artist.handle, 'service', linkedServiceId)
        : null,
  };
}

function normalizeDiscountPercent(raw: number): { fraction: number; percent: number } | null {
  if (!Number.isFinite(raw) || raw <= 0) return null;
  if (raw <= 1) {
    return raw < 1 ? { fraction: raw, percent: Math.max(1, Math.round(raw * 100)) } : null;
  }
  if (raw < 100) {
    return { fraction: raw / 100, percent: Math.round(raw) };
  }
  return null;
}

function findActiveDiscountFromList(
  rec: UnknownRecord,
  basePrice: number,
  nowMs: number,
): { discountedMinor: number; percent: number } | null {
  const rawDiscounts = Array.isArray(rec.discounts)
    ? rec.discounts
    : asRecord(rec.discounts)
      ? [rec.discounts]
      : [];
  if (rawDiscounts.length === 0) return null;

  const activeEndDate = asString(rec.activeDiscountEndDate);
  let best: { discountedMinor: number; percent: number; matchesEndDate: boolean } | null = null;

  for (const entry of rawDiscounts) {
    const d = asRecord(entry);
    if (!d) continue;

    const status = asString(d.status)?.toUpperCase();
    if (status && status !== 'PUBLISHED' && status !== 'ACTIVE') {
      continue;
    }

    const startStr = asString(d.startDate);
    const endStr = asString(d.endDate);
    const startMs = startStr ? Date.parse(startStr) : Number.NaN;
    const endMs = endStr ? Date.parse(endStr) : Number.NaN;
    if (Number.isFinite(startMs) && startMs > nowMs) continue;
    if (Number.isFinite(endMs) && endMs <= nowMs) continue;

    let discountedMinor: number | null = null;
    let percent: number | null = null;

    const rawPct =
      asNumber(d.percentage) ?? asNumber(d.discountPercentage) ?? asNumber(d.discountPercent);
    const normPct = rawPct !== null ? normalizeDiscountPercent(rawPct) : null;
    if (normPct) {
      discountedMinor = Math.round(basePrice * (1 - normPct.fraction));
      percent = normPct.percent;
    } else {
      const fixedOff =
        asNumber(d.amount) ?? asNumber(d.fixedAmount) ?? asNumber(d.discountAmount);
      if (fixedOff !== null && fixedOff > 0 && fixedOff < basePrice) {
        discountedMinor = Math.max(0, Math.round(basePrice - fixedOff));
        percent = Math.max(1, Math.round((fixedOff / basePrice) * 100));
      }
    }

    if (discountedMinor === null || percent === null || discountedMinor >= basePrice) {
      continue;
    }

    const matchesEndDate = Boolean(activeEndDate && endStr && endStr === activeEndDate);
    if (
      !best ||
      (matchesEndDate && !best.matchesEndDate) ||
      (matchesEndDate === best.matchesEndDate && discountedMinor < best.discountedMinor)
    ) {
      best = { discountedMinor, percent, matchesEndDate };
    }
  }

  return best ? { discountedMinor: best.discountedMinor, percent: best.percent } : null;
}

function extractMoneyPair(rec: UnknownRecord): {
  price: Money | null;
  originalPrice: Money | null;
  discountPercent: number | null;
  isOnSale: boolean;
} {
  const currency = asString(rec.currency) ?? 'USD';
  const basePrice = asNumber(rec.basePrice) ?? asNumber(rec.price);
  if (basePrice === null) {
    return { price: null, originalPrice: null, discountPercent: null, isOnSale: false };
  }

  const nowMs = Date.now();
  const isStartingAt = asBool(rec.hasVariablePricing);

  // 1. VGen's real `discounts: [{ status: 'PUBLISHED', type: 'PERCENTAGE', percentage: 0.5, startDate, endDate }]`
  const activeListDiscount = findActiveDiscountFromList(rec, basePrice, nowMs);
  if (activeListDiscount) {
    return {
      price: moneyFromMinor(activeListDiscount.discountedMinor, currency, isStartingAt),
      originalPrice: moneyFromMinor(basePrice, currency),
      discountPercent: activeListDiscount.percent,
      isOnSale: true,
    };
  }

  // 2. Fallback for explicit discountedPrice / salePrice / discountPercentage fields
  const discountedPrice =
    asNumber(rec.discountedPrice) ?? asNumber(rec.salePrice) ?? asNumber(rec.activeDiscountPrice);
  const rawPct = asNumber(rec.discountPercentage) ?? asNumber(rec.discountPercent);
  const normPct = rawPct !== null ? normalizeDiscountPercent(rawPct) : null;

  if (discountedPrice !== null && discountedPrice >= 0 && discountedPrice < basePrice) {
    const pct =
      normPct?.percent ?? Math.max(1, Math.round(((basePrice - discountedPrice) / basePrice) * 100));
    return {
      price: moneyFromMinor(discountedPrice, currency, isStartingAt),
      originalPrice: moneyFromMinor(basePrice, currency),
      discountPercent: pct,
      isOnSale: true,
    };
  }

  if (normPct) {
    const computedSale = Math.round(basePrice * (1 - normPct.fraction));
    return {
      price: moneyFromMinor(computedSale, currency, isStartingAt),
      originalPrice: moneyFromMinor(basePrice, currency),
      discountPercent: normPct.percent,
      isOnSale: true,
    };
  }

  // 3. Only mark on sale via `activeDiscountEndDate` if it has not expired
  const endDateStr = asString(rec.activeDiscountEndDate);
  const endDateMs = endDateStr ? Date.parse(endDateStr) : Number.NaN;
  const hasActiveEndDate = Boolean(endDateStr && (!Number.isFinite(endDateMs) || endDateMs > nowMs));

  return {
    price: moneyFromMinor(basePrice, currency, isStartingAt),
    originalPrice: null,
    discountPercent: null,
    isOnSale: hasActiveEndDate,
  };
}

export function mapServiceCard(raw: unknown, fallbackArtist?: ArtistSummary): ServiceCard | null {
  const rec = asRecord(raw);
  if (!rec) return null;

  const id = asString(rec.serviceID) ?? asString(rec.id) ?? asString(rec._id);
  const title = asString(rec.serviceName) ?? asString(rec.title) ?? asString(rec.name);
  if (!id || !title) return null;

  const artist =
    rec.user || rec.artist || rec.userModeration
      ? mapArtistSummary(rec.user ?? rec.artist, rec.userModeration)
      : (fallbackArtist ?? mapArtistSummary({ userID: rec.userID }));

  const slug = asString(rec.slug) ?? asString(rec.urlSlug) ?? slugify(title);
  const isMature = asBool(rec.containsMatureContent) || asBool(rec.isMature);

  const media = extractMediaList(
    rec.galleryItems ?? rec.showcaseItems ?? rec.images ?? rec.media ?? rec.previewImages,
    isMature,
    title,
  );
  if (media.length === 0) {
    const single = toMediaAsset(
      asString(rec.bannerURL) ?? asString(rec.thumbnailURL) ?? asString(rec.coverImageURL),
      { isMature, alt: title },
    );
    if (single) media.push(single);
  }

  const pricing = extractMoneyPair(rec);
  const availability = parseAvailability(rec.status ?? rec.availability ?? rec.serviceStatus);
  const rating = mapRatingSummary(rec.serviceReviewStats ?? rec.artistReviewStats ?? rec.reviewStats);
  const requestType = (asString(rec.requestType) ?? asString(rec.orderType) ?? '').toUpperCase();

  return {
    id,
    slug,
    title,
    artist,
    media,
    availability,
    price: pricing.price,
    originalPrice: pricing.originalPrice,
    discountPercent: pricing.discountPercent,
    isOnSale: pricing.isOnSale,
    isInstantOrder: requestType.includes('INSTANT') || asBool(rec.isInstantOrder),
    rating,
    categorySlug: asString(rec.categorySlug) ?? asString(rec.category) ?? null,
    isMature,
    canonicalUrl: vgenUrls.canonicalService(artist.handle, slug, id),
  };
}

export function mapProductCard(raw: unknown, fallbackSeller?: ArtistSummary): ProductCard | null {
  const rec = asRecord(raw);
  if (!rec) return null;

  const id = asString(rec.productID) ?? asString(rec.id) ?? asString(rec._id);
  const title = asString(rec.productName) ?? asString(rec.title) ?? asString(rec.name);
  if (!id || !title) return null;

  const seller =
    rec.user || rec.seller || rec.userModeration
      ? mapArtistSummary(rec.user ?? rec.seller, rec.userModeration)
      : (fallbackSeller ?? mapArtistSummary({ userID: rec.userID }));

  const slug = asString(rec.slug) ?? asString(rec.urlSlug) ?? slugify(title);
  const isMature = asBool(rec.containsMatureContent) || asBool(rec.isMature);

  const media = extractMediaList(
    rec.galleryItems ?? rec.images ?? rec.media ?? rec.previewImages,
    isMature,
    title,
  );
  if (media.length === 0) {
    const single = toMediaAsset(
      asString(rec.thumbnailURL) ?? asString(rec.coverImageURL) ?? asString(rec.bannerURL),
      { isMature, alt: title },
    );
    if (single) media.push(single);
  }

  const pricing = extractMoneyPair(rec);
  const rating = mapRatingSummary(
    rec.shopReviewStats ?? rec.productReviewStats ?? rec.artistReviewStats ?? rec.reviewStats,
  );

  return {
    id,
    slug,
    title,
    seller,
    media,
    price: pricing.price,
    originalPrice: pricing.originalPrice,
    discountPercent: pricing.discountPercent,
    isOnSale: pricing.isOnSale,
    soldCount: asNumber(rec.totalSold) ?? asNumber(rec.soldCount) ?? asNumber(rec.salesCount) ?? 0,
    rating,
    categorySlug: asString(rec.categorySlug) ?? asString(rec.category) ?? null,
    isMature,
    canonicalUrl: vgenUrls.canonicalProduct(seller.handle, slug, id),
  };
}

export function mapArtistReview(raw: unknown): ArtistReview | null {
  const rec = asRecord(raw);
  if (!rec) return null;

  const id =
    asString(rec.reviewID) ?? asString(rec.productReviewID) ?? asString(rec._id) ?? asString(rec.id);
  const rating = asNumber(rec.rating);
  if (!id || rating === null) return null;

  const reviewer = asRecord(rec.reviewerDetails);
  const clientObj = asRecord(rec.client);
  const isAnonymous = asBool(rec.isAnonymous);
  const authorName = isAnonymous
    ? 'Anonymous Client'
    : (asString(reviewer?.displayName) ??
      asString(clientObj?.displayName) ??
      asString(rec.authorName) ??
      'Verified Client');

  const showcase = asRecord(rec.showcase);
  const showcaseMedia = showcase
    ? extractMediaList(
        showcase.showcaseItems ?? showcase.galleryItems,
        asBool(showcase.containsMatureContent),
      )
    : [];
  const primaryHighlight = showcaseMedia[0] ?? null;

  return {
    id,
    authorName,
    authorAvatarUrl: isAnonymous
      ? null
      : resolveVGenMediaUrl(
          asString(reviewer?.avatarURL) ??
            asString(clientObj?.avatarURL) ??
            asString(rec.authorAvatarUrl),
        ),
    rating,
    comment: asString(rec.reviewText) ?? asString(rec.comment) ?? '',
    serviceTitle: asString(rec.serviceName) ?? asString(rec.productName) ?? null,
    createdAt: asString(rec.created) ?? asString(rec.createdAt) ?? null,
    highlightImageUrl: primaryHighlight ? (primaryHighlight.thumbnailUrl ?? primaryHighlight.url) : null,
    highlightImageWidth: primaryHighlight?.width,
    highlightImageHeight: primaryHighlight?.height,
    highlightIsMature: showcase ? asBool(showcase.containsMatureContent) : false,
    highlightShowcaseId: asString(showcase?.showcaseID) ?? null,
  };
}
