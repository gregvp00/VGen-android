import { describe, expect, it } from 'vitest';
import {
  createVGenClient,
  isVGenError,
  type HttpRequest,
  type HttpResponse,
  type HttpTransport,
} from '../../src/index';

interface FixtureResponse {
  status: number;
  headers?: Record<string, string>;
  body: string | Record<string, unknown> | unknown[];
}

class FixtureTransport implements HttpTransport {
  readonly calls: HttpRequest[] = [];

  constructor(private readonly resolver: (req: HttpRequest) => FixtureResponse) {}

  async send(request: HttpRequest): Promise<HttpResponse> {
    this.calls.push(request);
    const res = this.resolver(request);
    const isString = typeof res.body === 'string';
    const textBody = isString ? (res.body as string) : JSON.stringify(res.body);
    const headers: Record<string, string> = {
      'content-type': isString ? 'text/html; charset=utf-8' : 'application/json',
      ...res.headers,
    };
    return {
      status: res.status,
      headers,
      text: async () => textBody,
      json: async <T = unknown>() => JSON.parse(textBody) as T,
    };
  }
}

function wrapRscHtml(flightLines: string[], ogTitle = 'VGen', ogDesc = ''): string {
  const combined = flightLines.join('\n') + '\n';
  return `<!doctype html><html><head><title>${ogTitle}</title><meta property="og:title" content="${ogTitle}"/><meta property="og:description" content="${ogDesc}"/></head><body><script>self.__next_f.push([1,${JSON.stringify(combined)}])</script></body></html>`;
}

describe('VGenClient contract tests (isolated from UI)', () => {
  it('fetches and maps showcase feed from api.vgen.co', async () => {
    const transport = new FixtureTransport((req) => {
      if (req.url.includes('/discoverability/portfolio/showcases/feed/top')) {
        return {
          status: 200,
          body: {
            hasMore: true,
            showcases: [
              {
                showcaseID: 'sc-11111111-aaaa',
                userID: 'u-1',
                title: 'Cel Shaded VTuber',
                tags: ['vtuber', 'oc'],
                showcaseItems: [
                  {
                    type: 'IMAGE',
                    url: 'https://storage.vgen.co/uploads/u-1/art.webp',
                    dimensions: { width: 1200, height: 1600 },
                  },
                ],
                containsMatureContent: true,
                isAvailableAsService: true,
                linkedServiceID: 'svc-99999999',
                likeCount: 42,
                userModeration: {
                  username: 'kumoart',
                  displayName: 'Kumo Art',
                  role: 'VERIFIED',
                  accountType: 'INDIVIDUAL',
                },
                user: {
                  username: 'kumoart',
                  displayName: 'Kumo Art',
                  avatarURL: 'https://storage.vgen.co/uploads/u-1/avatar.webp',
                  badges: { starSeller: true },
                  moderation: { role: 'VERIFIED' },
                },
              },
            ],
          },
        };
      }
      return { status: 404, body: { error: 'not found' } };
    });

    const client = createVGenClient({ transport });
    const page = await client.discovery.getShowcaseFeed({ sort: 'trending', tag: 'vtuber' });

    expect(page.source).toBe('api');
    expect(page.hasMore).toBe(true);
    expect(page.items).toHaveLength(1);
    expect(page.items[0]).toMatchObject({
      id: 'sc-11111111-aaaa',
      title: 'Cel Shaded VTuber',
      isMature: true,
      likeCount: 42,
      availability: 'OPEN',
      artist: {
        handle: 'kumoart',
        displayName: 'Kumo Art',
        isVerified: true,
        isStarSeller: true,
      },
    });
  });

  it('falls back to SSR/RSC parser for category commission pages', async () => {
    const html = wrapRscHtml([
      `1:${JSON.stringify({
        userID: 'u-22',
        username: 'deth',
        displayName: 'deth',
        avatarURL: 'https://storage.vgen.co/uploads/u-22/av.webp',
        moderation: { role: 'VERIFIED' },
      })}`,
      `2:${JSON.stringify({
        serviceID: 'svc-22222222',
        userID: 'u-22',
        serviceName: 'Cel shaded drawing',
        basePrice: 6500,
        currency: 'USD',
        availability: { slots: { totalRemaining: 3, type: 'LIMITED' } },
        galleryItems: [{ url: 'https://storage.vgen.co/uploads/u-22/cel.webp' }],
        artistReviewStats: { averageRating: 5.0, totalReviews: 110 },
      })}`,
    ]);

    const transport = new FixtureTransport((req) => {
      if (req.url.includes('https://vgen.co/catalogue/illustrations')) {
        return { status: 200, body: html };
      }
      return { status: 404, body: 'not found' };
    });

    const client = createVGenClient({ transport });
    const page = await client.commissions.list({ categorySlug: 'illustrations' });

    expect(page.source).toBe('rsc');
    expect(page.items).toHaveLength(1);
    expect(page.items[0]?.title).toBe('Cel shaded drawing');
    expect(page.items[0]?.price?.amountMinor).toBe(6500);
    expect(page.items[0]?.artist.handle).toBe('deth');
    expect(page.items[0]?.rating).toEqual({ average: 5, count: 110 });
  });

  it('hydrates artist profile from RSC and enriches showcases via api.vgen.co', async () => {
    const html = wrapRscHtml(
      [
        `1:${JSON.stringify({
          userID: 'u-zhutopia',
          username: 'Zhutopia',
          displayName: 'Zhutopia',
          bio: JSON.stringify([{ type: 'paragraph', children: [{ text: 'Chibi illustrator!' }] }]),
          avatarURL: 'https://storage.vgen.co/uploads/z/av.webp',
          bannerURL: 'https://storage.vgen.co/uploads/z/banner.webp',
          moderation: { role: 'VERIFIED' },
          artistReviewStats: { averageRating: 5.0, totalReviews: 88 },
        })}`,
        `2:${JSON.stringify({
          serviceID: 'svc-chibi-001',
          userID: 'u-zhutopia',
          serviceName: 'Chibi 01 Piece',
          basePrice: 4000,
          currency: 'USD',
          status: 'OPEN',
        })}`,
      ],
      'Zhutopia (@Zhutopia) | VGen',
    );

    const transport = new FixtureTransport((req) => {
      if (req.url === 'https://vgen.co/Zhutopia') {
        return { status: 200, body: html };
      }
      if (req.url.includes('/discoverability/portfolio/showcases/u-zhutopia')) {
        return {
          status: 200,
          body: [
            {
              showcaseID: 'sc-z-111111',
              title: 'Zhenzhu Name Card',
              showcaseItems: [{ url: 'https://storage.vgen.co/uploads/z/card.webp' }],
              likeCount: 19,
              userModeration: { username: 'Zhutopia', displayName: 'Zhutopia' },
            },
          ],
        };
      }
      if (req.url.includes('/user/u-zhutopia')) {
        return {
          status: 200,
          body: {
            username: 'Zhutopia',
            displayName: 'Zhutopia',
            avatarURL: 'https://storage.vgen.co/uploads/z/av.webp',
            badges: { starSeller: true },
            moderation: { role: 'VERIFIED' },
          },
        };
      }
      return { status: 404, body: {} };
    });

    const client = createVGenClient({ transport });
    const profile = await client.artists.getProfile('Zhutopia');

    expect(profile.handle).toBe('Zhutopia');
    expect(profile.bio).toBe('Chibi illustrator!');
    expect(profile.isStarSeller).toBe(true);
    expect(profile.services).toHaveLength(1);
    expect(profile.showcases).toHaveLength(1);
    expect(profile.showcases[0]?.title).toBe('Zhenzhu Name Card');
  });

  it('combines service page RSC, policy API, and reviews API', async () => {
    const html = wrapRscHtml([
      `1:${JSON.stringify({
        serviceID: 'e0f7325e-b01b',
        userID: 'u-zhutopia',
        policyID: 'pol-1',
        requestFormID: 'rf-1',
        serviceName: 'Chibi 01',
        basePrice: 3500,
        currency: 'USD',
        description: JSON.stringify([{ type: 'paragraph', children: [{ text: 'Cute chibi art' }] }]),
        galleryItems: [{ url: 'https://storage.vgen.co/uploads/z/chibi.webp' }],
      })}`,
    ]);

    const transport = new FixtureTransport((req) => {
      if (req.url.includes('/Zhutopia/service/chibi-01/e0f7325e-b01b')) {
        return { status: 200, body: html };
      }
      if (req.url.includes('/discoverability/reviews/service/e0f7325e-b01b')) {
        return {
          status: 200,
          body: [
            {
              reviewID: 'rev-1',
              rating: 5,
              reviewText: 'Super fast and adorable!',
              isAnonymous: false,
              reviewerDetails: { displayName: 'ClientA' },
              showcase: {
                showcaseID: 'sc-rev-1',
                containsMatureContent: false,
                showcaseItems: [
                  {
                    type: 'IMAGE',
                    url: 'https://storage.vgen.co/uploads/z/verified/rev1.webp',
                    dimensions: { width: 1600, height: 1200 },
                  },
                ],
              },
            },
          ],
        };
      }
      if (req.url.includes('/commission/service/policy/pol-1')) {
        return {
          status: 200,
          body: { policy: { name: 'Standard ToS', text: 'No AI training allowed.' } },
        };
      }
      if (req.url.includes('/commission/service/request-form/rf-1')) {
        return {
          status: 200,
          body: {
            requestForm: {
              formCurrency: 'USD',
              form: [
                {
                  questionType: 'LICENSES',
                  licenseTypes: [
                    { key: 'personal', label: 'Personal', isEnabled: true, isExtraCost: false },
                    {
                      key: 'commercialContent',
                      label: 'Commercial: Content',
                      isEnabled: true,
                      isExtraCost: true,
                      pricing: { type: 'PERCENTAGE', percentage: 0.5, fixedAmount: 0 },
                    },
                    {
                      key: 'commercialMerchandising',
                      label: 'Commercial: Merchandising',
                      isEnabled: true,
                      isExtraCost: true,
                      pricing: { type: 'PERCENTAGE', percentage: 1, fixedAmount: 0 },
                    },
                  ],
                },
              ],
            },
          },
        };
      }
      return { status: 404, body: {} };
    });

    const client = createVGenClient({ transport });
    const { service, reviews } = await client.commissions.getService(
      'Zhutopia',
      'chibi-01',
      'e0f7325e-b01b',
    );

    expect(service.description).toBe('Cute chibi art');
    expect(service.termsSummary).toBe('No AI training allowed.');
    expect(service.licenses).toEqual([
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
        percentIncrease: 50,
        priceIncrease: null,
      },
      {
        key: 'commercialMerchandising',
        label: 'Commercial: Merchandising',
        isEnabled: true,
        isExtraCost: true,
        percentIncrease: 100,
        priceIncrease: null,
      },
    ]);
    expect(reviews).toHaveLength(1);
    expect(reviews[0]?.authorName).toBe('ClientA');
    expect(reviews[0]?.highlightImageUrl).toBe(
      'https://storage.vgen.co/uploads/z/verified/rev1.webp',
    );
    expect(reviews[0]?.highlightImageWidth).toBe(1600);
    expect(reviews[0]?.highlightImageHeight).toBe(1200);
  });

  it('classifies bot challenges cleanly with canonicalUrl without infinite loops', async () => {
    const transport = new FixtureTransport(() => ({
      status: 403,
      body: '<html><title>Just a moment...</title><body>cf-browser-verification</body></html>',
    }));

    const client = createVGenClient({ transport, maxRetries: 2 });
    let caught: unknown;
    try {
      await client.artists.getProfile('blockedartist');
    } catch (err) {
      caught = err;
    }

    expect(isVGenError(caught)).toBe(true);
    if (isVGenError(caught)) {
      expect(caught.code).toBe('BOT_CHALLENGE');
      expect(caught.canonicalUrl).toBe('https://vgen.co/blockedartist');
    }
    expect(transport.calls).toHaveLength(1);
  });

  it('converts currency using exchange rates', async () => {
    const transport = new FixtureTransport(() => ({
      status: 200,
      body: { EUR: 0.92, JPY: 150 },
    }));
    const client = createVGenClient({ transport });
    const rates = await client.rates.getExchangeRates();

    const eur = client.rates.convertMoney({ amountMinor: 10000, currency: 'USD' }, 'EUR', rates);
    expect(eur).toEqual({ amountMinor: 9200, currency: 'EUR', isStartingAt: false });

    const jpy = client.rates.convertMoney({ amountMinor: 1000, currency: 'USD' }, 'JPY', rates);
    expect(jpy).toEqual({ amountMinor: 1500, currency: 'JPY', isStartingAt: false });
  });
});
