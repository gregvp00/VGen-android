import { vgenUrls, stripLeadingAt } from '../config/routes';
import { moneyFromMinor, parsePriceText } from '../core/currency';
import {
  extractMediaList,
  mapArtistReview,
  mapArtistSummary,
  mapProductCard,
  mapRatingSummary,
  mapServiceCard,
  mapShowcaseCard,
  parseAvailability,
  slugify,
} from '../mappers/entities';
import { resolveVGenMediaUrl, toMediaAsset } from '../mappers/media';
import { slateToPlainText } from '../mappers/slate';
import type {
  ArtistProfile,
  ArtistReview,
  ArtistSocialLink,
  ArtistSummary,
  HomeSnapshot,
  LicenseOption,
  ProductCard,
  ProductDetail,
  ServiceCard,
  ServiceDetail,
  ServiceTierOption,
  ShowcaseCard,
  ShowcaseDetail,
  WorkQueueItem,
} from '../schemas/common';
import { parseHtmlDocument } from './html-parser';
import { extractNextFlightBundle, findRscRecords } from './rsc-extractor';

type UnknownRecord = Record<string, unknown>;

function asString(val: unknown): string | null {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
}

function asNumber(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function dedupeById<T extends { readonly id: string }>(items: readonly T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

function isServiceRecord(rec: UnknownRecord): boolean {
  return (
    (typeof rec.serviceID === 'string' && rec.serviceID.length >= 8) &&
    (typeof rec.serviceName === 'string' || typeof rec.title === 'string' || typeof rec.name === 'string')
  );
}

function isProductRecord(rec: UnknownRecord): boolean {
  return (
    (typeof rec.productID === 'string' && rec.productID.length >= 8) &&
    (typeof rec.productName === 'string' || typeof rec.title === 'string' || typeof rec.name === 'string')
  );
}

function isShowcaseRecord(rec: UnknownRecord): boolean {
  return (
    typeof rec.showcaseID === 'string' &&
    rec.showcaseID.length >= 8 &&
    Array.isArray(rec.showcaseItems)
  );
}

function extractUserLookup(bundle: ReturnType<typeof extractNextFlightBundle>): Map<string, ArtistSummary> {
  const map = new Map<string, ArtistSummary>();
  const users = findRscRecords(
    bundle,
    (rec) =>
      typeof rec.userID === 'string' &&
      (typeof rec.username === 'string' || typeof rec.displayName === 'string'),
    250,
  );

  for (const rec of users) {
    const userId = asString(rec.userID);
    if (!userId) continue;
    const summary = mapArtistSummary(rec);
    if (summary.handle !== 'unknown' || !map.has(userId)) {
      map.set(userId, summary);
    }
  }
  return map;
}

/**
 * Fallback DOM anchor scanner for service/product cards when Next.js chunks omit fields.
 */
function scrapeDomServiceLinks(html: string, categorySlug: string | null): ServiceCard[] {
  const { root } = parseHtmlDocument(html);
  const links = root.querySelectorAll('a[href*="/service/"]');
  const out: ServiceCard[] = [];

  for (const a of links) {
    const href = a.getAttribute('href') ?? '';
    const match = href.match(/^\/([^/]+)\/service\/([^/]+)\/([A-Za-z0-9-]{8,})/);
    if (!match?.[1] || !match[2] || !match[3]) continue;
    const [, handle, slug, id] = match;
    const imgSrc = a.querySelector('img')?.getAttribute('src') ?? null;
    const title =
      a.querySelector('h2, h3, h4')?.text?.trim() ||
      a.getAttribute('title')?.trim() ||
      a.text?.trim().split('\n')[0]?.trim() ||
      slug.replace(/-/g, ' ');
    if (!title || title.length < 2) continue;

    const media = toMediaAsset(imgSrc, { alt: title });
    const price = parsePriceText(a.text ?? '');
    const artist: ArtistSummary = {
      handle,
      displayName: handle,
      avatarUrl: null,
      badges: [],
      isVerified: false,
      isStarSeller: false,
      isStudio: false,
    };

    out.push({
      id,
      slug,
      title,
      artist,
      media: media ? [media] : [],
      availability: (a.text ?? '').toUpperCase().includes('WAITLIST') ? 'WAITLIST' : 'OPEN',
      price,
      isOnSale: (a.text ?? '').toLowerCase().includes('sale'),
      isInstantOrder: false,
      rating: null,
      categorySlug,
      isMature: false,
      canonicalUrl: vgenUrls.canonicalService(handle, slug, id),
    });
  }

  return dedupeById(out);
}

function scrapeDomProductLinks(html: string, categorySlug: string | null): ProductCard[] {
  const { root } = parseHtmlDocument(html);
  const links = root.querySelectorAll('a[href*="/product/"]');
  const out: ProductCard[] = [];

  for (const a of links) {
    const href = a.getAttribute('href') ?? '';
    const match = href.match(/^\/([^/]+)\/product\/([^/]+)\/([A-Za-z0-9-]{8,})/);
    if (!match?.[1] || !match[2] || !match[3]) continue;
    const [, handle, slug, id] = match;
    const imgSrc = a.querySelector('img')?.getAttribute('src') ?? null;
    const title =
      a.querySelector('h2, h3, h4')?.text?.trim() ||
      a.getAttribute('title')?.trim() ||
      a.text?.trim().split('\n')[0]?.trim() ||
      slug.replace(/-/g, ' ');
    if (!title || title.length < 2) continue;

    const media = toMediaAsset(imgSrc, { alt: title });
    const price = parsePriceText(a.text ?? '');
    const seller: ArtistSummary = {
      handle,
      displayName: handle,
      avatarUrl: null,
      badges: [],
      isVerified: false,
      isStarSeller: false,
      isStudio: false,
    };

    out.push({
      id,
      slug,
      title,
      seller,
      media: media ? [media] : [],
      price,
      isOnSale: (a.text ?? '').toLowerCase().includes('off'),
      soldCount: 0,
      rating: null,
      categorySlug,
      isMature: false,
      canonicalUrl: vgenUrls.canonicalProduct(handle, slug, id),
    });
  }

  return dedupeById(out);
}

export function parseHomePageHtml(html: string): HomeSnapshot {
  const bundle = extractNextFlightBundle(html);
  const userMap = extractUserLookup(bundle);

  const rawServices = findRscRecords(bundle, isServiceRecord, 40);
  const rscServices = dedupeById(
    rawServices
      .map((rec) => {
        const uid = asString(rec.userID);
        return mapServiceCard(rec, uid ? userMap.get(uid) : undefined);
      })
      .filter((item): item is ServiceCard => item !== null),
  );

  const rawProducts = findRscRecords(bundle, isProductRecord, 40);
  const rscProducts = dedupeById(
    rawProducts
      .map((rec) => {
        const uid = asString(rec.userID);
        return mapProductCard(rec, uid ? userMap.get(uid) : undefined);
      })
      .filter((item): item is ProductCard => item !== null),
  );

  const rawShowcases = findRscRecords(bundle, isShowcaseRecord, 40);
  const rscShowcases = dedupeById(
    rawShowcases
      .map((rec) => mapShowcaseCard(rec))
      .filter((item): item is ShowcaseCard => item !== null),
  );

  const featuredServices =
    rscServices.length > 0 ? rscServices : scrapeDomServiceLinks(html, null);
  const featuredProducts =
    rscProducts.length > 0 ? rscProducts : scrapeDomProductLinks(html, null);

  return {
    featuredServices: featuredServices.slice(0, 20),
    featuredProducts: featuredProducts.slice(0, 20),
    initialShowcases: rscShowcases.slice(0, 20),
    source: rscServices.length > 0 || rscProducts.length > 0 ? 'rsc' : 'html',
  };
}

export function parseCatalogueServicesHtml(
  html: string,
  categorySlug: string | null,
): ServiceCard[] {
  const bundle = extractNextFlightBundle(html);
  const userMap = extractUserLookup(bundle);
  const rawServices = findRscRecords(bundle, isServiceRecord, 80);

  const mapped = dedupeById(
    rawServices
      .map((rec) => {
        const uid = asString(rec.userID);
        const card = mapServiceCard(rec, uid ? userMap.get(uid) : undefined);
        return card && categorySlug && !card.categorySlug
          ? { ...card, categorySlug }
          : card;
      })
      .filter((item): item is ServiceCard => item !== null),
  );

  return mapped.length > 0 ? mapped : scrapeDomServiceLinks(html, categorySlug);
}

export function parseCatalogueProductsHtml(
  html: string,
  categorySlug: string | null,
): ProductCard[] {
  const bundle = extractNextFlightBundle(html);
  const userMap = extractUserLookup(bundle);
  const rawProducts = findRscRecords(bundle, isProductRecord, 80);

  const mapped = dedupeById(
    rawProducts
      .map((rec) => {
        const uid = asString(rec.userID);
        const card = mapProductCard(rec, uid ? userMap.get(uid) : undefined);
        return card && categorySlug && !card.categorySlug
          ? { ...card, categorySlug }
          : card;
      })
      .filter((item): item is ProductCard => item !== null),
  );

  return mapped.length > 0 ? mapped : scrapeDomProductLinks(html, categorySlug);
}

export interface ParsedArtistPageResult {
  readonly profile: ArtistProfile;
  readonly userId: string | null;
}

export function parseArtistPageHtml(html: string, rawHandle: string): ParsedArtistPageResult {
  const handle = stripLeadingAt(rawHandle);
  const canonicalUrl = vgenUrls.canonicalArtist(handle);
  const { meta } = parseHtmlDocument(html);
  const bundle = extractNextFlightBundle(html);

  const artistRecords = findRscRecords(
    bundle,
    (rec) => {
      const uname = asString(rec.username);
      if (uname && uname.toLowerCase() === handle.toLowerCase()) {
        return true;
      }
      return Boolean(asString(rec.userID) && (rec.bio !== undefined || rec.artistReviewStats));
    },
    10,
  );

  const primary =
    artistRecords.find(
      (r) => asString(r.username)?.toLowerCase() === handle.toLowerCase() && r.bio !== undefined,
    ) ??
    artistRecords.find((r) => asString(r.username)?.toLowerCase() === handle.toLowerCase()) ??
    artistRecords[0] ??
    {};

  const userId = asString(primary.userID) ?? asString(primary.id) ?? null;
  const summary = mapArtistSummary({
    ...primary,
    username: asString(primary.username) ?? handle,
    displayName:
      asString(primary.displayName) ??
      meta.ogTitle?.replace(/\s*\(@[^)]+\).*/, '').replace(/\s*\|\s*VGen.*/i, '').trim() ??
      handle,
    avatarURL: asString(primary.avatarURL) ?? meta.ogImage,
  });

  const bio =
    slateToPlainText(primary.bio ?? primary.about ?? primary.tagline) ||
    meta.ogDescription ||
    meta.description ||
    '';

function inferSocialPlatform(url: string, fallback?: string | null): string {
  const lower = url.toLowerCase();
  if (lower.includes('twitter.com') || lower.includes('x.com/')) return 'X / Twitter';
  if (lower.includes('bsky.app')) return 'Bluesky';
  if (lower.includes('twitch.tv')) return 'Twitch';
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'YouTube';
  if (lower.includes('instagram.com')) return 'Instagram';
  if (lower.includes('tiktok.com')) return 'TikTok';
  if (lower.includes('discord.gg') || lower.includes('discord.com')) return 'Discord';
  if (lower.includes('carrd.co')) return 'Carrd';
  if (lower.includes('ko-fi.com')) return 'Ko-fi';
  if (lower.includes('patreon.com')) return 'Patreon';
  if (lower.includes('pixiv.net')) return 'Pixiv';
  if (lower.includes('vsona.co')) return 'VSONA';
  if (lower.includes('linktr.ee')) return 'Linktree';
  if (lower.includes('toyhou.se')) return 'Toyhouse';
  if (lower.includes('deviantart.com')) return 'DeviantArt';
  if (lower.includes('artstation.com')) return 'ArtStation';
  if (lower.includes('tumblr.com')) return 'Tumblr';
  if (lower.includes('skeb.jp')) return 'Skeb';
  if (lower.includes('booth.pm')) return 'BOOTH';
  if (fallback && fallback.toLowerCase() !== 'link' && fallback.toLowerCase() !== 'other') {
    return fallback;
  }
  const hostMatch = url.match(/^https?:\/\/(?:www\.)?([^/?#]+)/i);
  return hostMatch?.[1] ?? 'Website';
}

  const socials: ArtistSocialLink[] = [];
  const seenSocialUrls = new Set<string>();
  const pushSocial = (entry: ArtistSocialLink) => {
    const key = entry.url.trim().toLowerCase().replace(/\/+$/, '');
    if (seenSocialUrls.has(key)) return;
    seenSocialUrls.add(key);
    socials.push(entry);
  };
  const rawSocials = primary.socials ?? primary.socialLinks ?? primary.links;
  if (Array.isArray(rawSocials)) {
    for (const item of rawSocials) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as UnknownRecord;
      const url = asString(rec.url) ?? asString(rec.link);
      if (!url) continue;
      const fullUrl = url.startsWith('http') ? url : `https://${url}`;
      const rawPlatform = asString(rec.platform) ?? asString(rec.type);
      const platform = inferSocialPlatform(fullUrl, rawPlatform);
      const explicitLabel = asString(rec.label) ?? asString(rec.handle) ?? asString(rec.title);
      pushSocial({
        platform,
        url: fullUrl,
        label:
          explicitLabel && explicitLabel.toLowerCase() !== 'link' ? explicitLabel : platform,
      });
    }
  } else if (rawSocials && typeof rawSocials === 'object') {
    for (const [platformKey, val] of Object.entries(rawSocials as UnknownRecord)) {
      const url = asString(val);
      if (!url) continue;
      const fullUrl = url.startsWith('http') ? url : `https://${url}`;
      const platform = inferSocialPlatform(fullUrl, platformKey);
      pushSocial({
        platform,
        url: fullUrl,
        label: platform,
      });
    }
  }

  const services = dedupeById(
    findRscRecords(bundle, isServiceRecord, 60)
      .map((rec) => mapServiceCard(rec, summary))
      .filter((item): item is ServiceCard => item !== null),
  );

  const products = dedupeById(
    findRscRecords(bundle, isProductRecord, 60)
      .map((rec) => mapProductCard(rec, summary))
      .filter((item): item is ProductCard => item !== null),
  );

  const showcases = dedupeById(
    findRscRecords(bundle, isShowcaseRecord, 60)
      .map((rec) => mapShowcaseCard(rec))
      .filter((item): item is ShowcaseCard => item !== null),
  );

  const reviews = dedupeById(
    findRscRecords(
      bundle,
      (rec) =>
        (typeof rec.reviewID === 'string' || typeof rec.productReviewID === 'string') &&
        typeof rec.rating === 'number',
      30,
    )
      .map((rec) => mapArtistReview(rec))
      .filter((item): item is ArtistReview => item !== null),
  );

  const queue: WorkQueueItem[] = findRscRecords(
    bundle,
    (rec) =>
      typeof rec.commissionID === 'string' &&
      typeof rec.status === 'string' &&
      (typeof rec.serviceName === 'string' || typeof rec.title === 'string'),
    30,
  ).map((rec, idx) => ({
    id: asString(rec.commissionID) ?? `q-${idx}`,
    title: asString(rec.title) ?? asString(rec.serviceName) ?? 'Commission',
    status: asString(rec.status) ?? 'WIP',
    serviceTitle: asString(rec.serviceName) ?? null,
    updatedAt: asString(rec.modified) ?? asString(rec.updatedAt) ?? null,
  }));

  const anyOpen = services.some((s) => s.availability === 'OPEN');
  const anyWaitlist = services.some((s) => s.availability === 'WAITLIST');
  const availability =
    summary.availability && summary.availability !== 'UNKNOWN'
      ? summary.availability
      : anyOpen
        ? 'OPEN'
        : anyWaitlist
          ? 'WAITLIST'
          : 'UNKNOWN';

  return {
    userId,
    profile: {
      handle: summary.handle,
      displayName: summary.displayName,
      bio,
      avatarUrl: summary.avatarUrl,
      bannerUrl: resolveVGenMediaUrl(asString(primary.bannerURL) ?? asString(primary.bannerUrl)),
      localTimeZone: asString(primary.timezone) ?? asString(primary.timeZone) ?? null,
      availability,
      badges: summary.badges,
      isVerified: summary.isVerified,
      isStarSeller: summary.isStarSeller,
      isStudio: summary.isStudio,
      rating: mapRatingSummary(primary.artistReviewStats ?? primary.reviewStats),
      followerCount: asNumber(primary.followerCount) ?? asNumber(primary.followersCount) ?? null,
      completedCommissions:
        asNumber(primary.completedCommissionsCount) ?? asNumber(primary.totalCompleted) ?? null,
      socials,
      services,
      products,
      showcases,
      queue,
      reviews,
      termsOfService: slateToPlainText(primary.termsOfService ?? primary.tos) || null,
      canonicalUrl,
    },
  };
}

function extractLicensesFromRecord(raw: unknown, currency: string): LicenseOption[] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
  const licenseInfo = raw as UnknownRecord;
  const standardKeys: readonly { key: string; label: string }[] = [
    { key: 'personal', label: 'Personal' },
    { key: 'commercialContent', label: 'Commercial: Content' },
    { key: 'commercialMerchandising', label: 'Commercial: Merchandising' },
  ];

  const out: LicenseOption[] = [];
  const seen = new Set<string>();

  const parseEntry = (key: string, defaultLabel: string, rawEntry: unknown) => {
    if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) return;
    const entry = rawEntry as UnknownRecord;
    if (typeof entry.isEnabled !== 'boolean' && key !== 'personal') return;

    const isEnabled = entry.isEnabled === true;
    const isExtraCost = entry.isExtraCost === true;
    const label = asString(entry.label) ?? defaultLabel;

    let percentIncrease: number | null = null;
    let priceIncrease = null;

    if (isEnabled && isExtraCost) {
      const pct = asNumber(entry.percentage);
      const baseMinor = asNumber(entry.basePrice) ?? asNumber(entry.fixedAmount);
      if (pct !== null && pct > 0) {
        percentIncrease = pct <= 10 ? Math.round(pct * 100) : Math.round(pct);
      } else if (baseMinor !== null && baseMinor > 0) {
        priceIncrease = moneyFromMinor(baseMinor, currency);
      }
    }

    seen.add(key);
    out.push({
      key,
      label,
      isEnabled,
      isExtraCost,
      percentIncrease,
      priceIncrease,
    });
  };

  for (const def of standardKeys) {
    parseEntry(def.key, def.label, licenseInfo[def.key]);
  }

  // Include any additional custom licenses enabled on shop listings
  for (const [key, val] of Object.entries(licenseInfo)) {
    if (seen.has(key)) continue;
    if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
    const rec = val as UnknownRecord;
    if (rec.isEnabled === true && asString(rec.label)) {
      parseEntry(key, asString(rec.label)!, rec);
    }
  }

  return out;
}

export interface ParsedServicePageResult {
  readonly detail: ServiceDetail;
  readonly policyId: string | null;
  readonly requestFormId: string | null;
  readonly userId: string | null;
}

export function parseServicePageHtml(
  html: string,
  rawHandle: string,
  slug: string,
  id: string,
): ParsedServicePageResult {
  const handle = stripLeadingAt(rawHandle);
  const canonicalUrl = vgenUrls.canonicalService(handle, slug, id);
  const { meta } = parseHtmlDocument(html);
  const bundle = extractNextFlightBundle(html);
  const userMap = extractUserLookup(bundle);

  const candidates = findRscRecords(
    bundle,
    (rec) => asString(rec.serviceID) === id || isServiceRecord(rec),
    20,
  );
  const primary = candidates.find((rec) => asString(rec.serviceID) === id) ?? candidates[0] ?? {};
  const userId = asString(primary.userID) ?? null;
  const fallbackArtist: ArtistSummary =
    (userId ? userMap.get(userId) : undefined) ?? {
      handle,
      displayName: handle,
      avatarUrl: null,
      badges: [],
      isVerified: false,
      isStarSeller: false,
      isStudio: false,
    };

  const baseCard = mapServiceCard(
    {
      ...primary,
      serviceID: id,
      slug,
      serviceName:
        asString(primary.serviceName) ??
        asString(primary.title) ??
        meta.ogTitle?.replace(/\s*\|\s*VGen.*/i, '').trim() ??
        slug.replace(/-/g, ' '),
    },
    fallbackArtist,
  );

  const ogMedia = toMediaAsset(meta.ogImage, { alt: baseCard?.title ?? slug });
  const media =
    baseCard && baseCard.media.length > 0 ? baseCard.media : ogMedia ? [ogMedia] : [];

  const currency = asString(primary.currency) ?? baseCard?.price?.currency ?? 'USD';
  const rawTiers = Array.isArray(primary.options)
    ? primary.options
    : Array.isArray(primary.addOns)
      ? primary.addOns
      : Array.isArray(primary.tiers)
        ? primary.tiers
        : [];

  const tiers: ServiceTierOption[] = [];
  for (let i = 0; i < rawTiers.length; i += 1) {
    const item = rawTiers[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as UnknownRecord;
    const name = asString(rec.name) ?? asString(rec.title) ?? asString(rec.label);
    if (!name) continue;
    const priceMinor = asNumber(rec.price) ?? asNumber(rec.basePrice);
    tiers.push({
      id: asString(rec.id) ?? asString(rec.optionID) ?? `tier-${i}`,
      name,
      description: slateToPlainText(rec.description) || null,
      price: priceMinor !== null ? moneyFromMinor(priceMinor, currency) : null,
    });
  }

  const tags = Array.isArray(primary.tags)
    ? primary.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
    : [];

  const availabilityObj =
    primary.availability && typeof primary.availability === 'object'
      ? (primary.availability as UnknownRecord)
      : null;
  const slotsObj =
    availabilityObj?.slots && typeof availabilityObj.slots === 'object'
      ? (availabilityObj.slots as UnknownRecord)
      : null;

  const detail: ServiceDetail = {
    id,
    slug,
    title:
      baseCard?.title ??
      meta.ogTitle?.replace(/\s*\|\s*VGen.*/i, '').trim() ??
      slug.replace(/-/g, ' '),
    artist: baseCard?.artist ?? fallbackArtist,
    media,
    availability: baseCard?.availability ?? parseAvailability(primary.availability),
    price: baseCard?.price ?? null,
    originalPrice: baseCard?.originalPrice ?? null,
    discountPercent: baseCard?.discountPercent ?? null,
    isOnSale: baseCard?.isOnSale ?? false,
    isInstantOrder: baseCard?.isInstantOrder ?? false,
    rating: baseCard?.rating ?? null,
    categorySlug: baseCard?.categorySlug ?? null,
    isMature: baseCard?.isMature ?? false,
    canonicalUrl,
    description:
      slateToPlainText(primary.description) ||
      meta.ogDescription ||
      meta.description ||
      'Open this service on VGen to see full request options and deliverables.',
    turnaroundText: asString(primary.turnaroundTime) ?? asString(primary.deliveryTime) ?? null,
    slotsAvailable: asNumber(slotsObj?.totalRemaining) ?? null,
    waitlistAvailable: baseCard?.availability === 'WAITLIST',
    commercialUseIncluded:
      typeof primary.commercialUse === 'boolean' ? primary.commercialUse : null,
    tiers,
    licenses: extractLicensesFromRecord(primary.licenseInfo, currency),
    tags,
    termsSummary: slateToPlainText(primary.policyText ?? primary.termsOfService) || null,
  };

  return {
    detail,
    policyId: asString(primary.policyID) ?? null,
    requestFormId: asString(primary.requestFormID) ?? null,
    userId,
  };
}

export interface ParsedProductPageResult {
  readonly detail: ProductDetail;
  readonly userId: string | null;
}

export function parseProductPageHtml(
  html: string,
  rawHandle: string,
  slug: string,
  id: string,
): ParsedProductPageResult {
  const handle = stripLeadingAt(rawHandle);
  const canonicalUrl = vgenUrls.canonicalProduct(handle, slug, id);
  const { meta } = parseHtmlDocument(html);
  const bundle = extractNextFlightBundle(html);
  const userMap = extractUserLookup(bundle);

  const candidates = findRscRecords(
    bundle,
    (rec) => asString(rec.productID) === id || isProductRecord(rec),
    20,
  );
  const primary = candidates.find((rec) => asString(rec.productID) === id) ?? candidates[0] ?? {};
  const userId = asString(primary.userID) ?? null;
  const fallbackSeller: ArtistSummary =
    (userId ? userMap.get(userId) : undefined) ?? {
      handle,
      displayName: handle,
      avatarUrl: null,
      badges: [],
      isVerified: false,
      isStarSeller: false,
      isStudio: false,
    };

  const baseCard = mapProductCard(
    {
      ...primary,
      productID: id,
      slug,
      productName:
        asString(primary.productName) ??
        asString(primary.title) ??
        meta.ogTitle?.replace(/\s*\|\s*VGen.*/i, '').trim() ??
        slug.replace(/-/g, ' '),
    },
    fallbackSeller,
  );

  const ogMedia = toMediaAsset(meta.ogImage, { alt: baseCard?.title ?? slug });
  const media =
    baseCard && baseCard.media.length > 0 ? baseCard.media : ogMedia ? [ogMedia] : [];

  const tags = Array.isArray(primary.tags)
    ? primary.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
    : [];

  const fileHighlights: string[] = [];
  if (Array.isArray(primary.additionalDetails)) {
    for (const item of primary.additionalDetails) {
      if (typeof item === 'string' && item.trim()) {
        fileHighlights.push(item.trim());
      } else if (item && typeof item === 'object') {
        const rec = item as UnknownRecord;
        const label = asString(rec.label) ?? asString(rec.title);
        const value = asString(rec.value) ?? asString(rec.text);
        if (label && value) fileHighlights.push(`${label}: ${value}`);
        else if (label || value) fileHighlights.push((label ?? value)!);
      }
    }
  }

  const descParts = [
    slateToPlainText(primary.description),
    slateToPlainText(primary.details),
  ].filter(Boolean);

  const policyLines: string[] = [];
  const licenseInfo =
    primary.licenseInfo && typeof primary.licenseInfo === 'object'
      ? (primary.licenseInfo as UnknownRecord)
      : null;

  if (licenseInfo) {
    const checkLicense = (key: string, label: string) => {
      const entry =
        licenseInfo[key] && typeof licenseInfo[key] === 'object'
          ? (licenseInfo[key] as UnknownRecord)
          : null;
      if (!entry) return;
      if (entry.isEnabled === true) {
        policyLines.push(
          entry.isExtraCost === true ? `• ${label}: Available (add-on)` : `• ${label}: Included`,
        );
      } else if (entry.isEnabled === false) {
        policyLines.push(`• ${label}: Not included`);
      }
    };
    checkLicense('personal', 'Personal Use');
    checkLicense('commercialContent', 'Commercial Content (Streaming / Video)');
    checkLicense('commercialMerchandising', 'Commercial Merchandising');
  }

  const refundPolicy =
    primary.refundPolicy && typeof primary.refundPolicy === 'object'
      ? (primary.refundPolicy as UnknownRecord)
      : null;
  if (refundPolicy) {
    const enabled = refundPolicy.isEnabled === true;
    const tagline = asString(refundPolicy.tagline);
    const details = slateToPlainText(refundPolicy.details);
    policyLines.push(
      enabled
        ? `• Refund Policy: ${tagline || 'Refunds available under seller terms'}`
        : '• Refund Policy: Digital goods are non-refundable unless required by law',
    );
    if (details) {
      policyLines.push(details);
    }
  }

  const extraPolicyText = slateToPlainText(primary.policyText ?? primary.termsOfService);
  if (extraPolicyText) {
    policyLines.push(extraPolicyText);
  }

  const detail: ProductDetail = {
    id,
    slug,
    title:
      baseCard?.title ??
      meta.ogTitle?.replace(/\s*\|\s*VGen.*/i, '').trim() ??
      slug.replace(/-/g, ' '),
    seller: baseCard?.seller ?? fallbackSeller,
    media,
    price: baseCard?.price ?? null,
    originalPrice: baseCard?.originalPrice ?? null,
    discountPercent: baseCard?.discountPercent ?? null,
    isOnSale: baseCard?.isOnSale ?? false,
    soldCount: baseCard?.soldCount ?? 0,
    rating: baseCard?.rating ?? null,
    categorySlug: baseCard?.categorySlug ?? null,
    isMature: baseCard?.isMature ?? false,
    canonicalUrl,
    description:
      descParts.join('\n\n') ||
      meta.ogDescription ||
      meta.description ||
      'Open this product on VGen to view full files and license options.',
    licenseSummary: asString(primary.licenseType) ?? null,
    licenses: extractLicensesFromRecord(
      primary.licenseInfo,
      asString(primary.currency) ?? baseCard?.price?.currency ?? 'USD',
    ),
    termsSummary:
      policyLines.length > 0
        ? policyLines.join('\n')
        : 'Standard VGen digital product terms apply. Check the product listing on VGen before checkout for full licensing details.',
    tags,
    fileHighlights,
  };

  return { detail, userId };
}

export interface ParsedShowcasePageResult {
  readonly detail: ShowcaseDetail;
  readonly userId: string | null;
}

export function parseShowcasePageHtml(
  html: string,
  rawHandle: string,
  slug: string,
  id: string,
): ParsedShowcasePageResult {
  const handle = stripLeadingAt(rawHandle);
  const canonicalUrl = vgenUrls.canonicalShowcase(handle, slug, id);
  const { meta } = parseHtmlDocument(html);
  const bundle = extractNextFlightBundle(html);

  const candidates = findRscRecords(
    bundle,
    (rec) => asString(rec.showcaseID) === id || isShowcaseRecord(rec),
    20,
  );
  const primary = candidates.find((rec) => asString(rec.showcaseID) === id) ?? candidates[0] ?? {};
  const userId = asString(primary.userID) ?? null;

  const isMature = primary.containsMatureContent === true;
  const title =
    asString(primary.title) ??
    meta.ogTitle?.replace(/\s*\|\s*VGen.*/i, '').trim() ??
    slug.replace(/-/g, ' ');

  const gallery = extractMediaList(primary.showcaseItems ?? primary.galleryItems, isMature, title);
  const ogMedia = toMediaAsset(meta.ogImage, { isMature, alt: title });
  const finalGallery = gallery.length > 0 ? gallery : ogMedia ? [ogMedia] : [];

  const artist =
    primary.user || primary.userModeration
      ? mapArtistSummary(primary.user, primary.userModeration)
      : {
          handle,
          displayName: handle,
          avatarUrl: null,
          badges: [],
          isVerified: false,
          isStarSeller: false,
          isStudio: false,
        };

  const tags = Array.isArray(primary.tags)
    ? primary.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
    : [];

  const linkedServiceId = asString(primary.linkedServiceID);

  const detail: ShowcaseDetail = {
    id,
    slug: asString(primary.slug) ?? slugify(title),
    title,
    artist,
    media:
      finalGallery[0] ?? {
        url: '',
        kind: 'image',
        alt: title,
        isMature,
      },
    gallery: finalGallery,
    availability: primary.isAvailableAsService === true ? 'OPEN' : 'UNKNOWN',
    likeCount: asNumber(primary.likeCount) ?? 0,
    isMature,
    tags,
    canonicalUrl,
    linkedServiceUrl: linkedServiceId
      ? vgenUrls.canonicalService(artist.handle, 'service', linkedServiceId)
      : null,
    description:
      slateToPlainText(primary.description) || slateToPlainText(meta.ogDescription) || '',
    createdAt: asString(primary.created) ?? null,
  };

  return { detail, userId };
}
