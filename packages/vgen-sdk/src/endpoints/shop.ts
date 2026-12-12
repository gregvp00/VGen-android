import { z } from 'zod';
import { VGEN_HOSTS } from '../config/hosts';
import { buildUrl, vgenUrls } from '../config/routes';
import type { AbortSignalLike, ResilientTransport } from '../core/transport';
import { mapProductCard } from '../mappers/entities';
import type { CursorPage, ProductCard } from '../schemas/common';
import { parseCatalogueProductsHtml } from '../scrapers/pages';
import type { CatalogueSort } from './commissions';

export interface ShopFilterParams {
  readonly categorySlug?: string | null;
  readonly query?: string | null;
  readonly sort?: CatalogueSort;
  readonly onSale?: boolean;
  readonly oneOfAKindOnly?: boolean;
  readonly cursor?: string | null;
  readonly limit?: number;
  readonly signal?: AbortSignalLike;
}

const ProductsSearchResponseSchema = z.object({
  nextCursor: z.string().nullable().optional(),
  products: z.array(z.unknown()),
});

export async function searchShopProducts(
  transport: ResilientTransport,
  params: ShopFilterParams = {},
): Promise<CursorPage<ProductCard>> {
  const canonicalUrl = vgenUrls.shop(params.categorySlug ?? undefined);
  const canTryApi = !params.categorySlug || Boolean(params.cursor) || Boolean(params.query);

  if (canTryApi) {
    try {
      const url = buildUrl(VGEN_HOSTS.api, '/shop/products/search');
      const payload: Record<string, unknown> = {};
      if (params.query?.trim()) payload.query = params.query.trim();
      if (params.onSale) payload.onSale = true;
      if (params.oneOfAKindOnly) payload.stockLimit = 1;
      if (params.cursor) payload.cursor = params.cursor;

      const raw = await transport.requestJson<unknown>(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        canonicalUrl,
        signal: params.signal,
      });

      const parsed = ProductsSearchResponseSchema.safeParse(raw);
      if (parsed.success && parsed.data.products.length > 0) {
        const mapped = parsed.data.products
          .map((item) => mapProductCard(item))
          .filter((item): item is ProductCard => item !== null);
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
      // Fall through cleanly to SSR/RSC parser.
    }
  }

  const pageUrl = buildUrl(
    VGEN_HOSTS.web,
    params.categorySlug
      ? `/shop/catalogue/${encodeURIComponent(params.categorySlug)}`
      : '/shop',
    {
      'sort-type': params.sort && params.sort !== 'trending' ? params.sort : undefined,
      'on-sale': params.onSale ? 'true' : undefined,
      'stock-limit': params.oneOfAKindOnly ? 1 : undefined,
    },
  );

  const html = await transport.requestHtml(pageUrl, {
    canonicalUrl,
    signal: params.signal,
  });

  const scraped = parseCatalogueProductsHtml(html, params.categorySlug ?? null);
  const filtered = params.query?.trim()
    ? scraped.filter((p) =>
        `${p.title} ${p.seller.displayName} ${p.seller.handle}`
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
