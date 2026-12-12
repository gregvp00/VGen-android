import { z } from 'zod';
import { VGEN_HOSTS } from '../config/hosts';
import { buildUrl, vgenUrls } from '../config/routes';
import { moneyFromMinor } from '../core/currency';
import { VGenError } from '../core/errors';
import type { AbortSignalLike, ResilientTransport } from '../core/transport';
import { mapArtistReview, mapArtistSummary, mapShowcaseCard } from '../mappers/entities';
import type {
  ArtistReview,
  ArtistSummary,
  AvailabilityStatus,
  CursorPage,
  LicenseOption,
  ShowcaseCard,
} from '../schemas/common';

export type FeedSort = 'trending' | 'latest' | 'random';

export interface ShowcaseFeedParams {
  readonly sort?: FeedSort;
  readonly cursor?: string | null;
  readonly showOnlyCommissions?: boolean;
  readonly showOnlyVerified?: boolean;
  readonly availability?: Exclude<AvailabilityStatus, 'UNKNOWN'> | null;
  readonly tag?: string | null;
  readonly signal?: AbortSignalLike;
}

export interface SearchAutocompleteResult {
  readonly tags: readonly { readonly name: string; readonly score: number }[];
  readonly users: readonly ArtistSummary[];
}

const ShowcaseFeedResponseSchema = z.object({
  hasMore: z.boolean().optional(),
  showcases: z.array(z.unknown()),
});

const AutocompleteResponseSchema = z.object({
  tags: z
    .array(
      z.object({
        name: z.string(),
        score: z.number().optional().default(0),
      }),
    )
    .optional()
    .default([]),
  users: z.array(z.unknown()).optional().default([]),
});

export async function fetchShowcaseFeed(
  transport: ResilientTransport,
  params: ShowcaseFeedParams = {},
): Promise<CursorPage<ShowcaseCard>> {
  const sort = params.sort ?? 'trending';
  const pageOrSkip = params.cursor ? Number(params.cursor) : 0;
  const safeOffset = Number.isFinite(pageOrSkip) && pageOrSkip >= 0 ? pageOrSkip : 0;

  const isTop = sort === 'trending';
  const path = isTop
    ? '/discoverability/portfolio/showcases/feed/top'
    : '/discoverability/portfolio/showcases/feed/latest';

  const queryParams: Record<string, string | number | boolean | undefined> = {
    showOnlyCommissions: params.showOnlyCommissions ?? false,
    showOnlyVerified: params.showOnlyVerified ?? true,
    serviceStatus: params.availability ?? undefined,
    matchTag: params.tag?.trim() || undefined,
  };

  if (isTop) {
    queryParams.skip = safeOffset;
  } else {
    queryParams.isRandom = sort === 'random';
    queryParams.textQueryPage = safeOffset;
  }

  const url = buildUrl(VGEN_HOSTS.api, path, queryParams);
  const raw = await transport.requestJson<unknown>(url, {
    canonicalUrl: vgenUrls.artists(),
    signal: params.signal,
  });

  const parsed = ShowcaseFeedResponseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new VGenError({
      code: 'PARSE_DRIFT',
      message: 'Unexpected showcase feed response shape from api.vgen.co.',
      url,
      canonicalUrl: vgenUrls.artists(),
      parser: 'discoverability.showcaseFeed',
      fieldPath: parsed.error.issues[0]?.path.join('.'),
      cause: parsed.error,
    });
  }

  const items: ShowcaseCard[] = [];
  for (const rawItem of parsed.data.showcases) {
    const mapped = mapShowcaseCard(rawItem);
    if (mapped) items.push(mapped);
  }

  const hasMore = parsed.data.hasMore ?? items.length >= 10;
  const nextOffset = isTop ? safeOffset + items.length : safeOffset + 1;

  return {
    items,
    hasMore: hasMore && items.length > 0,
    nextCursor: hasMore && items.length > 0 ? String(nextOffset) : null,
    source: 'api',
  };
}

export async function fetchSearchAutocomplete(
  transport: ResilientTransport,
  query: string,
  signal?: AbortSignalLike,
): Promise<SearchAutocompleteResult> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { tags: [], users: [] };
  }

  const url = buildUrl(
    VGEN_HOSTS.api,
    `/discoverability/search/${encodeURIComponent(trimmed)}`,
  );
  const raw = await transport.requestJson<unknown>(url, {
    canonicalUrl: vgenUrls.canonicalSearch(trimmed),
    signal,
  });

  const parsed = AutocompleteResponseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new VGenError({
      code: 'PARSE_DRIFT',
      message: 'Unexpected search autocomplete shape from api.vgen.co.',
      url,
      canonicalUrl: vgenUrls.canonicalSearch(trimmed),
      parser: 'discoverability.autocomplete',
      fieldPath: parsed.error.issues[0]?.path.join('.'),
      cause: parsed.error,
    });
  }

  return {
    tags: parsed.data.tags,
    users: parsed.data.users.map((u) => mapArtistSummary(u)),
  };
}

export async function fetchUserShowcases(
  transport: ResilientTransport,
  userId: string,
  options?: { limit?: number; showOnlyCommissions?: boolean; signal?: AbortSignalLike },
): Promise<ShowcaseCard[]> {
  const url = buildUrl(VGEN_HOSTS.api, `/discoverability/portfolio/showcases/${encodeURIComponent(userId)}`, {
    verifyAge: true,
    isDraftExcluded: true,
    showOnlyCommissions: options?.showOnlyCommissions ?? false,
    limit: options?.limit ?? 24,
  });

  const raw = await transport.requestJson<unknown>(url, { signal: options?.signal });
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { showcases?: unknown[] }).showcases)
      ? (raw as { showcases: unknown[] }).showcases
      : [];

  return list
    .map((item) => mapShowcaseCard(item))
    .filter((item): item is ShowcaseCard => item !== null);
}

export async function fetchServiceReviews(
  transport: ResilientTransport,
  serviceId: string,
  options?: { offset?: number; limit?: number; signal?: AbortSignalLike },
): Promise<ArtistReview[]> {
  const url = buildUrl(VGEN_HOSTS.api, `/discoverability/reviews/service/${encodeURIComponent(serviceId)}`, {
    offset: options?.offset ?? 0,
    limit: options?.limit ?? 10,
  });

  const raw = await transport.requestJson<unknown>(url, { signal: options?.signal });
  const list = Array.isArray(raw) ? raw : [];
  return list
    .map((item) => mapArtistReview(item))
    .filter((item): item is ArtistReview => item !== null);
}

export async function fetchProductReviews(
  transport: ResilientTransport,
  artistUserId: string,
  productId: string,
  options?: { offset?: number; limit?: number; signal?: AbortSignalLike },
): Promise<ArtistReview[]> {
  const url = buildUrl(
    VGEN_HOSTS.api,
    `/discoverability/product-reviews/artist/${encodeURIComponent(artistUserId)}`,
    {
      offset: options?.offset ?? 0,
      limit: options?.limit ?? 10,
      productID: productId,
    },
  );

  const raw = await transport.requestJson<unknown>(url, { signal: options?.signal });
  const list = Array.isArray(raw) ? raw : [];
  return list
    .map((item) => mapArtistReview(item))
    .filter((item): item is ArtistReview => item !== null);
}

export async function fetchUserById(
  transport: ResilientTransport,
  userId: string,
  signal?: AbortSignalLike,
): Promise<Record<string, unknown> | null> {
  const url = buildUrl(VGEN_HOSTS.api, `/user/${encodeURIComponent(userId)}`);
  const raw = await transport.requestJson<unknown>(url, { signal });
  return raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : null;
}

export async function fetchServicePolicy(
  transport: ResilientTransport,
  policyId: string,
  signal?: AbortSignalLike,
): Promise<{ name: string; text: string } | null> {
  const url = buildUrl(VGEN_HOSTS.api, `/commission/service/policy/${encodeURIComponent(policyId)}`);
  const raw = await transport.requestJson<unknown>(url, { signal });
  if (!raw || typeof raw !== 'object') return null;
  const policy = (raw as { policy?: Record<string, unknown> }).policy;
  if (!policy || typeof policy !== 'object') return null;
  const name = typeof policy.name === 'string' ? policy.name : 'Commission Policy';
  const text = typeof policy.text === 'string' ? policy.text : '';
  return { name, text };
}

function defaultLicenseLabel(key: string): string {
  if (key === 'personal') return 'Personal';
  if (key === 'commercialContent') return 'Commercial: Content';
  if (key === 'commercialMerchandising') return 'Commercial: Merchandising';
  return key;
}

export async function fetchServiceRequestFormLicenses(
  transport: ResilientTransport,
  requestFormId: string,
  fallbackCurrency = 'USD',
  signal?: AbortSignalLike,
): Promise<LicenseOption[]> {
  const url = buildUrl(
    VGEN_HOSTS.api,
    `/commission/service/request-form/${encodeURIComponent(requestFormId)}`,
  );
  const raw = await transport.requestJson<unknown>(url, { signal });
  if (!raw || typeof raw !== 'object') return [];

  const rf = (raw as { requestForm?: Record<string, unknown> }).requestForm;
  if (!rf || typeof rf !== 'object') return [];

  const currency =
    typeof rf.formCurrency === 'string' && rf.formCurrency.trim()
      ? rf.formCurrency.trim().toUpperCase()
      : fallbackCurrency;
  const questions = Array.isArray(rf.form)
    ? rf.form
    : Array.isArray(rf.questions)
      ? rf.questions
      : [];
  const licQuestion = questions.find(
    (q): q is Record<string, unknown> =>
      Boolean(q && typeof q === 'object' && (q as Record<string, unknown>).questionType === 'LICENSES'),
  );
  if (!licQuestion || !Array.isArray(licQuestion.licenseTypes)) return [];

  const out: LicenseOption[] = [];
  for (const item of licQuestion.licenseTypes) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const key = typeof rec.key === 'string' ? rec.key : null;
    if (!key) continue;

    const label =
      typeof rec.label === 'string' && rec.label.trim()
        ? rec.label.trim()
        : defaultLicenseLabel(key);
    const isEnabled = rec.isEnabled === true || (key === 'personal' && rec.isEnabled !== false);
    const isExtraCost = rec.isExtraCost === true;

    let percentIncrease: number | null = null;
    let priceIncrease = null;

    if (isEnabled && isExtraCost && rec.pricing && typeof rec.pricing === 'object') {
      const pricing = rec.pricing as Record<string, unknown>;
      const type = typeof pricing.type === 'string' ? pricing.type.toUpperCase() : '';
      const pct =
        typeof pricing.percentage === 'number' && Number.isFinite(pricing.percentage)
          ? pricing.percentage
          : null;
      const fixed =
        typeof pricing.fixedAmount === 'number' && Number.isFinite(pricing.fixedAmount)
          ? pricing.fixedAmount
          : null;

      if ((type === 'PERCENTAGE' || (type === '' && pct !== null && pct > 0)) && pct !== null && pct > 0) {
        percentIncrease = pct <= 10 ? Math.round(pct * 100) : Math.round(pct);
      } else if (fixed !== null && fixed > 0) {
        priceIncrease = moneyFromMinor(fixed, currency);
      }
    }

    out.push({
      key,
      label,
      isEnabled,
      isExtraCost,
      percentIncrease,
      priceIncrease,
    });
  }

  return out;
}

export async function fetchExchangeRates(
  transport: ResilientTransport,
  signal?: AbortSignalLike,
): Promise<Record<string, number>> {
  const url = buildUrl(VGEN_HOSTS.api, '/exchange-rate');
  const raw = await transport.requestJson<unknown>(url, { signal });
  if (!raw || typeof raw !== 'object') return {};

  const record = raw as Record<string, unknown>;
  const nestedRates =
    record.rates && typeof record.rates === 'object'
      ? (record.rates as Record<string, unknown>)
      : record;

  // VGen returns a 2D conversion matrix `{ rates: { USD: { EUR: 0.92, ... }, ... } }`.
  // Extract the USD base row when present, falling back to a flat `{ EUR: 0.92 }` map.
  const source =
    nestedRates.USD && typeof nestedRates.USD === 'object'
      ? (nestedRates.USD as Record<string, unknown>)
      : nestedRates;

  const rates: Record<string, number> = {};
  for (const [key, val] of Object.entries(source)) {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      rates[key.toUpperCase()] = val;
    }
  }
  return rates;
}
