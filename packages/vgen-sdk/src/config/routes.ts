import { VGEN_HOSTS } from './hosts';

export type QueryParamValue = string | number | boolean | null | undefined;

export function buildQueryString(params: Record<string, QueryParamValue>): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') {
      continue;
    }
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return parts.length > 0 ? `?${parts.join('&')}` : '';
}

export function buildUrl(
  base: string,
  path: string,
  params?: Record<string, QueryParamValue>,
): string {
  const normalizedBase = base.endsWith('/') ? base.slice(0, -1) : base;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const query = params ? buildQueryString(params) : '';
  return `${normalizedBase}${normalizedPath}${query}`;
}

export function stripLeadingAt(handle: string): string {
  return handle.trim().replace(/^@+/, '');
}

export const vgenUrls = {
  home: (): string => VGEN_HOSTS.web,
  commissions: (categorySlug?: string): string =>
    categorySlug
      ? buildUrl(VGEN_HOSTS.web, `/catalogue/${encodeURIComponent(categorySlug)}`)
      : buildUrl(VGEN_HOSTS.web, '/commission'),
  shop: (categorySlug?: string): string =>
    categorySlug
      ? buildUrl(VGEN_HOSTS.web, `/shop/catalogue/${encodeURIComponent(categorySlug)}`)
      : buildUrl(VGEN_HOSTS.web, '/shop'),
  artists: (): string => buildUrl(VGEN_HOSTS.web, '/artists'),
  challenge: (): string => buildUrl(VGEN_HOSTS.web, '/challenge'),
  vsona: (): string => VGEN_HOSTS.vsona,
  help: (): string => VGEN_HOSTS.help,
  terms: (): string => buildUrl(VGEN_HOSTS.web, '/terms-of-service'),
  privacy: (): string => buildUrl(VGEN_HOSTS.web, '/privacy-policy'),
  canonicalArtist: (handle: string): string =>
    buildUrl(VGEN_HOSTS.web, `/${encodeURIComponent(stripLeadingAt(handle))}`),
  canonicalService: (handle: string, slug: string, id: string): string =>
    buildUrl(
      VGEN_HOSTS.web,
      `/${encodeURIComponent(stripLeadingAt(handle))}/service/${encodeURIComponent(slug)}/${encodeURIComponent(id)}`,
    ),
  canonicalProduct: (handle: string, slug: string, id: string): string =>
    buildUrl(
      VGEN_HOSTS.web,
      `/${encodeURIComponent(stripLeadingAt(handle))}/product/${encodeURIComponent(slug)}/${encodeURIComponent(id)}`,
    ),
  canonicalShowcase: (handle: string, slug: string, id: string): string =>
    buildUrl(
      VGEN_HOSTS.web,
      `/${encodeURIComponent(stripLeadingAt(handle))}/portfolio/showcase/${encodeURIComponent(slug)}/${encodeURIComponent(id)}`,
    ),
  canonicalSearch: (query: string): string =>
    buildUrl(VGEN_HOSTS.web, '/search', { q: query }),
  canonicalCheckout: (targetPath: string): string => {
    if (targetPath.startsWith('http://') || targetPath.startsWith('https://')) {
      return targetPath;
    }
    return buildUrl(VGEN_HOSTS.web, targetPath);
  },
} as const;
