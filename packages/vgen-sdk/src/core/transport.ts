import { isBotChallengeHtml, VGenError } from './errors';

export interface AbortSignalLike {
  readonly aborted: boolean;
  addEventListener?(type: 'abort', listener: () => void): void;
  removeEventListener?(type: 'abort', listener: () => void): void;
}

export interface HttpFileUpload {
  readonly fieldName: string;
  readonly uri: string;
  readonly fileName: string;
  readonly mimeType: string;
}

export interface HttpRequest {
  readonly url: string;
  readonly method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  readonly headers?: Record<string, string>;
  readonly body?: string;
  readonly fileUpload?: HttpFileUpload;
  readonly signal?: AbortSignalLike;
}

export interface HttpResponse {
  readonly status: number;
  readonly headers: Record<string, string>;
  text(): Promise<string>;
  json<T = unknown>(): Promise<T>;
}

export interface HttpTransport {
  send(request: HttpRequest): Promise<HttpResponse>;
}

export interface SessionStore {
  getCookieHeader(): Promise<string | null>;
  getBearerToken?(): Promise<string | null>;
  setBearerToken?(token: string | null): Promise<void>;
  clear(): Promise<void>;
}

export interface ResilientTransportConfig {
  readonly transport: HttpTransport;
  readonly sessionStore?: SessionStore;
  readonly maxConcurrent?: number;
  readonly maxRetries?: number;
  readonly baseRetryDelayMs?: number;
  readonly defaultHeaders?: Record<string, string>;
}

declare function setTimeout(callback: () => void, ms?: number): unknown;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function isTrustedVGenAuthUrl(url: string): boolean {
  return (
    url === 'https://api.vgen.co' ||
    url.startsWith('https://api.vgen.co/') ||
    url === 'https://vgen.co' ||
    url.startsWith('https://vgen.co/')
  );
}

function getHeaderCaseInsensitive(
  headers: Record<string, string>,
  name: string,
): string | undefined {
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      return value;
    }
  }
  return undefined;
}

function parseRetryAfterMs(headers: Record<string, string>): number | undefined {
  const raw = getHeaderCaseInsensitive(headers, 'retry-after');
  if (!raw) return undefined;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, 60_000);
  }
  const timestamp = Date.parse(raw);
  if (Number.isFinite(timestamp)) {
    return Math.max(0, Math.min(timestamp - Date.now(), 60_000));
  }
  return undefined;
}

/**
 * Wraps any HttpTransport with bounded concurrency, polite exponential backoff,
 * optional session cookie injection, and unified VGenError classification.
 */
export class ResilientTransport {
  private readonly inner: HttpTransport;
  private readonly sessionStore?: SessionStore;
  private readonly maxConcurrent: number;
  private readonly maxRetries: number;
  private readonly baseRetryDelayMs: number;
  private readonly defaultHeaders: Record<string, string>;

  private activeCount = 0;
  private readonly waitQueue: Array<() => void> = [];
  private refreshInFlight: Promise<boolean> | null = null;

  constructor(config: ResilientTransportConfig) {
    this.inner = config.transport;
    this.sessionStore = config.sessionStore;
    this.maxConcurrent = Math.max(1, config.maxConcurrent ?? 4);
    this.maxRetries = Math.max(0, config.maxRetries ?? 2);
    this.baseRetryDelayMs = Math.max(50, config.baseRetryDelayMs ?? 400);
    this.defaultHeaders = {
      Accept: 'application/json, text/html;q=0.9, */*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
      ...config.defaultHeaders,
    };
  }

  async requestJson<T = unknown>(
    url: string,
    options?: {
      method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
      headers?: Record<string, string>;
      body?: string;
      fileUpload?: HttpFileUpload;
      canonicalUrl?: string;
      signal?: AbortSignalLike;
    },
  ): Promise<T> {
    const response = await this.sendWithResilience({
      url,
      method: options?.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        ...options?.headers,
      },
      body: options?.body,
      fileUpload: options?.fileUpload,
      signal: options?.signal,
    }, options?.canonicalUrl);

    const contentType = getHeaderCaseInsensitive(response.headers, 'content-type') ?? '';
    if (contentType.includes('text/html')) {
      const html = await response.text();
      if (isBotChallengeHtml(response.status, html)) {
        throw new VGenError({
          code: 'BOT_CHALLENGE',
          message: 'VGen requested human verification for this request.',
          status: response.status,
          url,
          canonicalUrl: options?.canonicalUrl ?? url,
        });
      }
      throw new VGenError({
        code: 'PARSE_DRIFT',
        message: 'Expected JSON payload from VGen API but received HTML.',
        status: response.status,
        url,
        canonicalUrl: options?.canonicalUrl ?? url,
        parser: 'json-endpoint',
      });
    }

    try {
      return await response.json<T>();
    } catch (cause) {
      throw new VGenError({
        code: 'PARSE_DRIFT',
        message: 'Failed to decode JSON response from VGen API.',
        status: response.status,
        url,
        canonicalUrl: options?.canonicalUrl ?? url,
        parser: 'json-endpoint',
        cause,
      });
    }
  }

  async requestVoid(
    url: string,
    options?: {
      method?: 'POST' | 'PATCH' | 'PUT' | 'DELETE';
      headers?: Record<string, string>;
      body?: string;
      canonicalUrl?: string;
      signal?: AbortSignalLike;
    },
  ): Promise<void> {
    await this.sendWithResilience(
      {
        url,
        method: options?.method ?? 'PATCH',
        headers: {
          Accept: 'application/json',
          ...options?.headers,
        },
        body: options?.body,
        signal: options?.signal,
      },
      options?.canonicalUrl,
    );
  }

  async requestHtml(
    url: string,
    options?: {
      headers?: Record<string, string>;
      canonicalUrl?: string;
      signal?: AbortSignalLike;
    },
  ): Promise<string> {
    const response = await this.sendWithResilience({
      url,
      method: 'GET',
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        ...options?.headers,
      },
      signal: options?.signal,
    }, options?.canonicalUrl);

    const html = await response.text();
    if (isBotChallengeHtml(response.status, html)) {
      throw new VGenError({
        code: 'BOT_CHALLENGE',
        message: 'VGen requested human verification for this page.',
        status: response.status,
        url,
        canonicalUrl: options?.canonicalUrl ?? url,
      });
    }
    return html;
  }

  private async tryRefreshSession(signal?: AbortSignalLike): Promise<boolean> {
    if (this.refreshInFlight) return this.refreshInFlight;

    const run = (async () => {
      try {
        const res = await this.inner.send({
          url: 'https://api.vgen.co/user/session/refresh',
          method: 'POST',
          headers: {
            ...this.defaultHeaders,
            Accept: 'application/json',
            'Content-Type': 'application/json',
            Origin: 'https://vgen.co',
            Referer: 'https://vgen.co/',
            'x-client-id': 'vgen-web',
          },
          body: '{}',
          signal,
        });
        if (res.status >= 200 && res.status < 300) {
          // Clear any expired static Bearer JWT so the freshly rotated HttpOnly cookie is used.
          let freshToken: string | null = null;
          try {
            const data = (await res.json()) as Record<string, unknown> | null;
            if (data && typeof data.token === 'string') {
              freshToken = data.token;
            }
          } catch {
            // 204 or non-token JSON body is normal for cookie-based refresh.
          }
          await this.sessionStore?.setBearerToken?.(freshToken);
          return true;
        }
        return false;
      } catch {
        return false;
      }
    })();

    this.refreshInFlight = run;
    try {
      return await run;
    } finally {
      this.refreshInFlight = null;
    }
  }

  private async sendWithResilience(
    request: HttpRequest,
    canonicalUrl?: string,
  ): Promise<HttpResponse> {
    let attempt = 0;
    let didRefreshAuth = false;

    while (true) {
      await this.acquireSlot();
      let shouldRefreshAfterSlot = false;
      try {
        const isVGenAuthTarget = isTrustedVGenAuthUrl(request.url);
        const cookie =
          isVGenAuthTarget && this.sessionStore
            ? await this.sessionStore.getCookieHeader()
            : null;
        const token =
          isVGenAuthTarget && this.sessionStore?.getBearerToken
            ? await this.sessionStore.getBearerToken()
            : null;
        const headers: Record<string, string> = {
          ...this.defaultHeaders,
          ...request.headers,
        };
        if (cookie && !headers.Cookie) {
          headers.Cookie = cookie;
        }
        if (token && !headers.Authorization) {
          headers.Authorization = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
        }

        const response = await this.inner.send({
          ...request,
          headers,
        });

        if (response.status >= 200 && response.status < 300) {
          return response;
        }

        if (response.status === 404) {
          throw new VGenError({
            code: 'NOT_FOUND',
            message: 'The requested VGen resource could not be found.',
            status: 404,
            url: request.url,
            canonicalUrl: canonicalUrl ?? request.url,
          });
        }

        if (response.status === 401) {
          const isApiAuthCandidate =
            !didRefreshAuth &&
            request.url.startsWith('https://api.vgen.co/') &&
            !request.url.includes('/user/session/refresh');
          if (isApiAuthCandidate && this.sessionStore) {
            shouldRefreshAfterSlot = true;
          } else {
            throw new VGenError({
              code: 'AUTH_REQUIRED',
              message: 'Sign in on VGen to access this resource.',
              status: 401,
              url: request.url,
              canonicalUrl: canonicalUrl ?? request.url,
            });
          }
        }

        if (shouldRefreshAfterSlot) {
          // Release concurrency slot before calling refresh (handled after finally).
        } else if (response.status === 403) {
          const bodyPreview = await response.text().catch(() => '');
          if (isBotChallengeHtml(403, bodyPreview)) {
            throw new VGenError({
              code: 'BOT_CHALLENGE',
              message: 'VGen blocked automated access with a verification check.',
              status: 403,
              url: request.url,
              canonicalUrl: canonicalUrl ?? request.url,
            });
          }
          throw new VGenError({
            code: 'AUTH_REQUIRED',
            message: 'Access to this VGen resource is forbidden.',
            status: 403,
            url: request.url,
            canonicalUrl: canonicalUrl ?? request.url,
          });
        } else if (response.status === 429) {
          const retryAfterMs = parseRetryAfterMs(response.headers);
          if (attempt < this.maxRetries) {
            attempt += 1;
            const waitMs = retryAfterMs ?? this.baseRetryDelayMs * 2 ** attempt;
            await delay(waitMs);
            continue;
          }
          throw new VGenError({
            code: 'RATE_LIMIT',
            message: 'VGen rate-limited this request. Please wait a moment and try again.',
            status: 429,
            url: request.url,
            canonicalUrl: canonicalUrl ?? request.url,
            retryAfterMs,
          });
        } else if (response.status >= 500 && attempt < this.maxRetries) {
          attempt += 1;
          await delay(this.baseRetryDelayMs * 2 ** (attempt - 1));
          continue;
        } else {
          throw new VGenError({
            code: 'HTTP_ERROR',
            message: `VGen returned HTTP ${response.status}.`,
            status: response.status,
            url: request.url,
            canonicalUrl: canonicalUrl ?? request.url,
          });
        }
      } catch (error) {
        if (error instanceof VGenError) {
          throw error;
        }
        if (attempt < this.maxRetries && !request.signal?.aborted) {
          attempt += 1;
          await delay(this.baseRetryDelayMs * 2 ** (attempt - 1));
          continue;
        }
        throw new VGenError({
          code: 'NETWORK_ERROR',
          message:
            error instanceof Error
              ? `Network request failed: ${error.message}`
              : 'Network request to VGen failed.',
          url: request.url,
          canonicalUrl: canonicalUrl ?? request.url,
          cause: error,
        });
      } finally {
        this.releaseSlot();
      }

      if (shouldRefreshAfterSlot) {
        didRefreshAuth = true;
        const refreshed = await this.tryRefreshSession(request.signal);
        if (refreshed) {
          continue;
        }
        throw new VGenError({
          code: 'AUTH_REQUIRED',
          message: 'Your VGen session expired. Please sign in again.',
          status: 401,
          url: request.url,
          canonicalUrl: canonicalUrl ?? request.url,
        });
      }
    }
  }

  private async acquireSlot(): Promise<void> {
    if (this.activeCount < this.maxConcurrent) {
      this.activeCount += 1;
      return;
    }
    await new Promise<void>((resolve) => {
      this.waitQueue.push(resolve);
    });
    this.activeCount += 1;
  }

  private releaseSlot(): void {
    this.activeCount = Math.max(0, this.activeCount - 1);
    const next = this.waitQueue.shift();
    if (next) {
      next();
    }
  }
}

export class InMemorySessionStore implements SessionStore {
  private cookie: string | null;
  private token: string | null;

  constructor(initialCookie: string | null = null, initialToken: string | null = null) {
    this.cookie = initialCookie;
    this.token = initialToken;
  }

  async getCookieHeader(): Promise<string | null> {
    return this.cookie;
  }

  async getBearerToken(): Promise<string | null> {
    return this.token;
  }

  async setCookieHeader(cookie: string | null): Promise<void> {
    this.cookie = cookie;
  }

  async setBearerToken(token: string | null): Promise<void> {
    this.token = token;
  }

  async clear(): Promise<void> {
    this.cookie = null;
    this.token = null;
  }
}
