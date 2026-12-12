import { VGEN_HOSTS } from '../config/hosts';
import { buildUrl } from '../config/routes';
import type { AbortSignalLike, ResilientTransport } from '../core/transport';
import { extractMediaList, mapProductCard, mapServiceCard } from '../mappers/entities';
import type { MediaAsset, ProductCard, ServiceCard } from '../schemas/common';

export type VGenListVisibility = 'PUBLIC' | 'PRIVATE';
export type VGenListItemKind = 'service' | 'product';

export interface VGenSavedListSummary {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly visibility: VGenListVisibility;
  readonly itemCount: number;
  readonly serviceCount: number;
  readonly productCount: number;
  readonly artistsCount?: number;
  readonly previewMedia: readonly MediaAsset[];
  readonly serviceIds: readonly string[];
  readonly productIds: readonly string[];
  readonly canonicalUrl: string;
}

export interface VGenSavedListItems {
  readonly list: VGenSavedListSummary | null;
  readonly services: readonly ServiceCard[];
  readonly products: readonly ProductCard[];
  readonly servicesNextCursor: string | null;
  readonly productsNextCursor: string | null;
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

function parseVisibility(raw: unknown): VGenListVisibility {
  const upper = asString(raw)?.toUpperCase();
  return upper === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC';
}

function mapRawSavedList(raw: unknown): VGenSavedListSummary | null {
  const rec = asRecord(raw);
  if (!rec) return null;

  const id = asString(rec.serviceListID) ?? asString(rec.listID) ?? asString(rec._id) ?? asString(rec.id);
  const name = asString(rec.name) ?? asString(rec.title);
  if (!id || !name) return null;

  const userId = asString(rec.userID) ?? asString(rec.ownerID) ?? '';
  const visibility = parseVisibility(rec.visibility);

  const rawServices = Array.isArray(rec.services) ? rec.services : [];
  const rawProducts = Array.isArray(rec.products) ? rec.products : [];

  const serviceIds: string[] = [];
  const productIds: string[] = [];
  const previewMedia: MediaAsset[] = [];

  for (const item of rawServices) {
    if (typeof item === 'string') {
      serviceIds.push(item);
      continue;
    }
    const obj = asRecord(item);
    if (!obj) continue;
    const sid = asString(obj.serviceID) ?? asString(obj.id) ?? asString(obj._id);
    if (sid) serviceIds.push(sid);
    if (previewMedia.length < 4) {
      const media = extractMediaList(
        obj.galleryItems ?? obj.showcaseItems ?? obj.images ?? obj.media,
        obj.containsMatureContent === true,
      );
      if (media[0]) previewMedia.push(media[0]);
    }
  }

  for (const item of rawProducts) {
    if (typeof item === 'string') {
      productIds.push(item);
      continue;
    }
    const obj = asRecord(item);
    if (!obj) continue;
    const pid = asString(obj.productID) ?? asString(obj.id) ?? asString(obj._id);
    if (pid) productIds.push(pid);
    if (previewMedia.length < 4) {
      const media = extractMediaList(
        obj.galleryItems ?? obj.images ?? obj.media,
        obj.containsMatureContent === true,
      );
      if (media[0]) previewMedia.push(media[0]);
    }
  }

  const serviceCount = asNumber(rec.serviceCount) ?? serviceIds.length;
  const productCount = asNumber(rec.productCount) ?? productIds.length;
  const itemCount =
    asNumber(rec.totalCount) ?? asNumber(rec.itemCount) ?? serviceCount + productCount;

  return {
    id,
    userId,
    name,
    visibility,
    itemCount,
    serviceCount,
    productCount,
    previewMedia,
    serviceIds,
    productIds,
    canonicalUrl: `${VGEN_HOSTS.web}/saved/lists/${encodeURIComponent(id)}`,
  };
}

/**
 * Fetches all VGen saved lists owned by `userId` (returns both PUBLIC and PRIVATE
 * lists when authenticated as that user), enriched with `/metadata` counts.
 */
export async function fetchUserSavedLists(
  transport: ResilientTransport,
  userId: string,
  signal?: AbortSignalLike,
): Promise<VGenSavedListSummary[]> {
  const url = buildUrl(VGEN_HOSTS.api, `/service-lists/users/${encodeURIComponent(userId)}`);
  const raw = await transport.requestJson<unknown>(url, { signal });
  const rec = asRecord(raw);
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(rec?.serviceLists)
      ? (rec.serviceLists as unknown[])
      : Array.isArray(rec?.lists)
        ? (rec.lists as unknown[])
        : [];

  const mapped = list
    .map((item) => mapRawSavedList(item))
    .filter((item): item is VGenSavedListSummary => item !== null);

  if (mapped.length === 0) return [];

  // Enrich with accurate metadata totals (e.g., when lists have more items than the preview slice).
  const enriched = await Promise.all(
    mapped.map(async (entry): Promise<VGenSavedListSummary> => {
      try {
        const metaUrl = buildUrl(
          VGEN_HOSTS.api,
          `/service-lists/${encodeURIComponent(entry.id)}/metadata`,
        );
        const metaRaw = await transport.requestJson<unknown>(metaUrl, { signal });
        const metaRec = asRecord(asRecord(metaRaw)?.metadata) ?? asRecord(metaRaw);
        const totalCount = asNumber(metaRec?.totalCount);
        const artistsCount = asNumber(metaRec?.artistsCount) ?? undefined;
        return {
          ...entry,
          itemCount: totalCount ?? entry.itemCount,
          artistsCount,
        };
      } catch {
        return entry;
      }
    }),
  );

  return enriched;
}

/**
 * Fetches the full Services & Shop Products inside a specific VGen saved list.
 */
export async function fetchSavedListItems(
  transport: ResilientTransport,
  listId: string,
  options?: {
    readonly limit?: number;
    readonly servicesCursor?: string | null;
    readonly productsCursor?: string | null;
    readonly signal?: AbortSignalLike;
  },
): Promise<VGenSavedListItems> {
  const limit = options?.limit ?? 40;
  const encodedId = encodeURIComponent(listId);

  const servicesUrl = buildUrl(VGEN_HOSTS.api, `/service-lists/${encodedId}/services`, {
    limit,
    nextCursor: options?.servicesCursor ?? undefined,
  });
  const productsUrl = buildUrl(VGEN_HOSTS.api, `/service-lists/${encodedId}/products`, {
    limit,
    nextCursor: options?.productsCursor ?? undefined,
  });
  const detailUrl = buildUrl(VGEN_HOSTS.api, `/service-lists/${encodedId}`);

  const [servicesRes, productsRes, detailRes] = await Promise.allSettled([
    transport.requestJson<unknown>(servicesUrl, { signal: options?.signal }),
    transport.requestJson<unknown>(productsUrl, { signal: options?.signal }),
    transport.requestJson<unknown>(detailUrl, { signal: options?.signal }),
  ]);

  let services: ServiceCard[] = [];
  let servicesNextCursor: string | null = null;
  if (servicesRes.status === 'fulfilled') {
    const rec = asRecord(servicesRes.value);
    const rawArr = Array.isArray(servicesRes.value)
      ? servicesRes.value
      : Array.isArray(rec?.services)
        ? (rec.services as unknown[])
        : [];
    services = rawArr
      .map((item) => mapServiceCard(item))
      .filter((item): item is ServiceCard => item !== null);
    servicesNextCursor = asString(rec?.nextCursor) ?? asString(asRecord(rec?.pagination)?.nextCursor);
  }

  let products: ProductCard[] = [];
  let productsNextCursor: string | null = null;
  if (productsRes.status === 'fulfilled') {
    const rec = asRecord(productsRes.value);
    const rawArr = Array.isArray(productsRes.value)
      ? productsRes.value
      : Array.isArray(rec?.products)
        ? (rec.products as unknown[])
        : [];
    products = rawArr
      .map((item) => mapProductCard(item))
      .filter((item): item is ProductCard => item !== null);
    productsNextCursor = asString(rec?.nextCursor) ?? asString(asRecord(rec?.pagination)?.nextCursor);
  }

  let list: VGenSavedListSummary | null = null;
  if (detailRes.status === 'fulfilled') {
    const detailRec = asRecord(detailRes.value);
    const listObj = asRecord(detailRec?.serviceList) ?? detailRec;
    list = mapRawSavedList(listObj);
    // Fallback if `/services` or `/products` returned empty while `/service-lists/:id` embedded them
    if (services.length === 0 && Array.isArray(detailRec?.services)) {
      services = (detailRec.services as unknown[])
        .map((item) => mapServiceCard(item))
        .filter((item): item is ServiceCard => item !== null);
    }
    if (products.length === 0 && Array.isArray(detailRec?.products)) {
      products = (detailRec.products as unknown[])
        .map((item) => mapProductCard(item))
        .filter((item): item is ProductCard => item !== null);
    }
  }

  if (
    servicesRes.status === 'rejected' &&
    productsRes.status === 'rejected' &&
    detailRes.status === 'rejected'
  ) {
    throw detailRes.reason;
  }

  return {
    list,
    services,
    products,
    servicesNextCursor,
    productsNextCursor,
  };
}

/**
 * Returns the VGen `serviceListID`s that currently contain the given service or shop product.
 */
export async function fetchListIdsForItem(
  transport: ResilientTransport,
  params: {
    readonly kind: VGenListItemKind;
    readonly itemId: string;
    readonly signal?: AbortSignalLike;
  },
): Promise<string[]> {
  const segment = params.kind === 'service' ? 'services' : 'products';
  const url = buildUrl(
    VGEN_HOSTS.api,
    `/service-lists/${segment}/${encodeURIComponent(params.itemId)}/service-list-ids`,
  );
  const raw = await transport.requestJson<unknown>(url, { signal: params.signal });
  const rec = asRecord(raw);
  const arr = Array.isArray(raw)
    ? raw
    : Array.isArray(rec?.serviceListIDs)
      ? (rec.serviceListIDs as unknown[])
      : Array.isArray(rec?.serviceListIds)
        ? (rec.serviceListIds as unknown[])
        : Array.isArray(rec?.listIDs)
          ? (rec.listIDs as unknown[])
          : Array.isArray(rec?.ids)
            ? (rec.ids as unknown[])
            : [];

  return arr.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
}

/**
 * Creates a new VGen saved list (PUBLIC or PRIVATE), optionally adding an initial service or product.
 */
export async function createSavedList(
  transport: ResilientTransport,
  params: {
    readonly name: string;
    readonly visibility: VGenListVisibility;
    readonly serviceId?: string | null;
    readonly productId?: string | null;
    readonly signal?: AbortSignalLike;
  },
): Promise<VGenSavedListSummary> {
  const url = buildUrl(VGEN_HOSTS.api, '/service-lists');
  const body: Record<string, unknown> = {
    name: params.name.trim(),
    visibility: params.visibility,
  };
  if (params.serviceId) body.serviceID = params.serviceId;
  if (params.productId) body.productID = params.productId;

  const raw = await transport.requestJson<unknown>(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: params.signal,
  });

  const rec = asRecord(raw);
  const mapped = mapRawSavedList(rec?.serviceList ?? rec);
  if (mapped) return mapped;

  return {
    id: asString(asRecord(rec?.serviceList)?.serviceListID) ?? `list-${Date.now()}`,
    userId: '',
    name: params.name.trim(),
    visibility: params.visibility,
    itemCount: params.serviceId || params.productId ? 1 : 0,
    serviceCount: params.serviceId ? 1 : 0,
    productCount: params.productId ? 1 : 0,
    previewMedia: [],
    serviceIds: params.serviceId ? [params.serviceId] : [],
    productIds: params.productId ? [params.productId] : [],
    canonicalUrl: `${VGEN_HOSTS.web}/saved`,
  };
}

/**
 * Renames a VGen saved list or changes its visibility (`PUBLIC` <-> `PRIVATE`).
 */
export async function updateSavedList(
  transport: ResilientTransport,
  params: {
    readonly listId: string;
    readonly name: string;
    readonly visibility: VGenListVisibility;
    readonly signal?: AbortSignalLike;
  },
): Promise<VGenSavedListSummary | null> {
  const url = buildUrl(VGEN_HOSTS.api, `/service-lists/${encodeURIComponent(params.listId)}`);
  const raw = await transport.requestJson<unknown>(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: params.name.trim(),
      visibility: params.visibility,
    }),
    signal: params.signal,
  });
  const rec = asRecord(raw);
  return mapRawSavedList(rec?.serviceList ?? rec);
}

/**
 * Permanently deletes a VGen saved list.
 */
export async function deleteSavedList(
  transport: ResilientTransport,
  listId: string,
  signal?: AbortSignalLike,
): Promise<boolean> {
  const url = buildUrl(VGEN_HOSTS.api, `/service-lists/${encodeURIComponent(listId)}`);
  await transport.requestVoid(url, {
    method: 'DELETE',
    signal,
  });
  return true;
}

/**
 * Adds a Service or Shop Product to a VGen saved list.
 */
export async function addItemToSavedList(
  transport: ResilientTransport,
  params: {
    readonly listId: string;
    readonly kind: VGenListItemKind;
    readonly itemId: string;
    readonly signal?: AbortSignalLike;
  },
): Promise<boolean> {
  const segment = params.kind === 'service' ? 'services' : 'products';
  const url = buildUrl(
    VGEN_HOSTS.api,
    `/service-lists/${encodeURIComponent(params.listId)}/${segment}`,
  );
  const body =
    params.kind === 'service' ? { serviceID: params.itemId } : { productID: params.itemId };
  await transport.requestVoid(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: params.signal,
  });
  return true;
}

/**
 * Removes a Service or Shop Product from a VGen saved list.
 */
export async function removeItemFromSavedList(
  transport: ResilientTransport,
  params: {
    readonly listId: string;
    readonly kind: VGenListItemKind;
    readonly itemId: string;
    readonly signal?: AbortSignalLike;
  },
): Promise<boolean> {
  const segment = params.kind === 'service' ? 'services' : 'products';
  const url = buildUrl(
    VGEN_HOSTS.api,
    `/service-lists/${encodeURIComponent(params.listId)}/${segment}/${encodeURIComponent(params.itemId)}`,
  );
  await transport.requestVoid(url, {
    method: 'DELETE',
    signal: params.signal,
  });
  return true;
}
