import { z } from 'zod';
import { VGEN_HOSTS } from '../config/hosts';
import { buildUrl, vgenUrls } from '../config/routes';
import type { AbortSignalLike, ResilientTransport } from '../core/transport';
import { mapServiceCard } from '../mappers/entities';
import type { AvailabilityStatus, CursorPage, ServiceCard } from '../schemas/common';
import { parseCatalogueServicesHtml } from '../scrapers/pages';

export type CatalogueSort = 'trending' | 'latest' | 'random';

export interface CommissionFilterParams {
  readonly categorySlug?: string | null;
  readonly query?: string | null;
  readonly sort?: CatalogueSort;
  readonly status?: Exclude<AvailabilityStatus, 'UNKNOWN'> | null;
  readonly onSale?: boolean;
  readonly verifiedOnly?: boolean;
  readonly cursor?: string | null;
  readonly limit?: number;
  readonly signal?: AbortSignalLike;
}

const ServicesSearchResponseSchema = z.object({
  nextCursor: z.string().nullable().optional(),
  services: z.array(z.unknown()),
});

export async function searchCommissionServices(
  transport: ResilientTransport,
  params: CommissionFilterParams = {},
): Promise<CursorPage<ServiceCard>> {
  const canonicalUrl = vgenUrls.commissions(params.categorySlug ?? undefined);

  // Strategy 1: Direct JSON search endpoint (`POST api.vgen.co/commission/services/search`).
  // When browsing a specific category page on first load without a cursor, try SSR/RSC if the
  // JSON endpoint does not accept slug filtering directly.
  const canTryApi = !params.categorySlug || Boolean(params.cursor) || Boolean(params.query);

  if (canTryApi) {
    try {
      const url = buildUrl(VGEN_HOSTS.api, '/commission/services/search');
      const payload: Record<string, unknown> = {};
      if (params.query?.trim()) payload.query = params.query.trim();
      if (params.status) payload.status = [params.status];
      if (params.onSale) payload.onSale = true;
      if (params.verifiedOnly) payload.artistRole = ['AFFILIATE', 'PARTNER'];
      if (params.cursor) payload.cursor = params.cursor;

      const raw = await transport.requestJson<unknown>(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        canonicalUrl,
        signal: params.signal,
      });

      const parsed = ServicesSearchResponseSchema.safeParse(raw);
      if (parsed.success && parsed.data.services.length > 0) {
        const mapped = parsed.data.services
          .map((item) => mapServiceCard(item))
          .filter((item): item is ServiceCard => item !== null);
        const items = params.onSale ? mapped.filter((item) => item.isOnSale) : mapped;

        if (items.length > 0 || (params.onSale && mapped.length > 0)) {
          return {
            items,
            nextCursor: parsed.data.nextCursor ?? null,
            hasMore: Boolean(parsed.data.nextCursor),
            source: 'api',
          };
        }
      }
    } catch {
      // Fall through cleanly to SSR/RSC scraper for resilience against undocumented body changes.
    }
  }

  // Strategy 2: Next.js App Router SSR/RSC page extraction on `/commission` or `/catalogue/<slug>`.
  const pageUrl = buildUrl(
    VGEN_HOSTS.web,
    params.categorySlug
      ? `/catalogue/${encodeURIComponent(params.categorySlug)}`
      : '/commission',
    {
      'sort-type': params.sort && params.sort !== 'trending' ? params.sort : undefined,
      status: params.status ?? undefined,
      'on-sale': params.onSale ? 'true' : undefined,
      'artist-role': params.verifiedOnly ? 'AFFILIATE,PARTNER' : undefined,
    },
  );

  const html = await transport.requestHtml(pageUrl, {
    canonicalUrl,
    signal: params.signal,
  });

  const scraped = parseCatalogueServicesHtml(html, params.categorySlug ?? null);
  const filtered = params.query?.trim()
    ? scraped.filter((s) =>
        `${s.title} ${s.artist.displayName} ${s.artist.handle}`
          .toLowerCase()
          .includes(params.query!.trim().toLowerCase()),
      )
    : scraped;

  return {
    items: filtered,
    nextCursor: null,
    hasMore: false,
    source: 'rsc',
  };
}
