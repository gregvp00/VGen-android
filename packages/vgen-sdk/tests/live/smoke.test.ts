import { describe, expect, it } from 'vitest';
import { createVGenClient, type HttpRequest, type HttpResponse, type HttpTransport } from '../../src/index';

const RUN_LIVE = process.env.VGEN_LIVE_TESTS === '1';

class NodeFetchTransport implements HttpTransport {
  async send(request: HttpRequest): Promise<HttpResponse> {
    const response = await fetch(request.url, {
      method: request.method ?? 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36',
        ...request.headers,
      },
      body: request.body,
    });
    const headers: Record<string, string> = {};
    response.headers.forEach((v, k) => {
      headers[k.toLowerCase()] = v;
    });
    return {
      status: response.status,
      headers,
      text: () => response.text(),
      json: <T = unknown>() => response.json() as Promise<T>,
    };
  }
}

describe.skipIf(!RUN_LIVE)('VGen live smoke checks (opt-in)', () => {
  const client = createVGenClient({ transport: new NodeFetchTransport(), maxConcurrent: 2 });

  it('reads public trending showcase feed', async () => {
    const page = await client.discovery.getShowcaseFeed({ sort: 'trending' });
    expect(page.items.length).toBeGreaterThan(0);
  }, 15_000);

  it('reads public autocomplete endpoint', async () => {
    const res = await client.search.autocomplete('chibi');
    expect(res.tags.length + res.users.length).toBeGreaterThan(0);
  }, 15_000);
});
