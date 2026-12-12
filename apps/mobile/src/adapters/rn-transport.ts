import type { HttpRequest, HttpResponse, HttpTransport } from '@vgen/sdk';

const DEFAULT_TIMEOUT_MS = 14_000;

/**
 * React Native / Android HttpTransport adapter injected into `@vgen/sdk`.
 * Keeps platform networking (`fetch`, `AbortController`, User-Agent) outside the SDK.
 */
export class ReactNativeHttpTransport implements HttpTransport {
  private readonly timeoutMs: number;

  constructor(timeoutMs = DEFAULT_TIMEOUT_MS) {
    this.timeoutMs = timeoutMs;
  }

  async send(request: HttpRequest): Promise<HttpResponse> {
    const controller = new AbortController();
    const effectiveTimeout = request.fileUpload ? Math.max(this.timeoutMs, 45_000) : this.timeoutMs;
    const timer = setTimeout(() => controller.abort(), effectiveTimeout);

    const onExternalAbort = () => controller.abort();
    if (request.signal?.aborted) {
      clearTimeout(timer);
      controller.abort();
    } else {
      request.signal?.addEventListener?.('abort', onExternalAbort);
    }

    try {
      if (!request.url.startsWith('https://')) {
        throw new Error('Refused non-HTTPS network request');
      }
      const isApiHost =
        request.url === 'https://api.vgen.co' || request.url.startsWith('https://api.vgen.co/');
      const isVGenOrigin =
        isApiHost ||
        request.url === 'https://vgen.co' ||
        request.url.startsWith('https://vgen.co/');
      let body: BodyInit | undefined = request.body;
      const mergedHeaders: Record<string, string> = {
        'User-Agent':
          'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
        ...(isApiHost
          ? {
              Origin: 'https://vgen.co',
              Referer: 'https://vgen.co/',
              'x-client-id': 'vgen-web',
            }
          : {}),
        ...request.headers,
      };

      if (request.fileUpload) {
        const form = new FormData();
        form.append(request.fileUpload.fieldName, {
          uri: request.fileUpload.uri,
          name: request.fileUpload.fileName,
          type: request.fileUpload.mimeType,
        } as unknown as Blob);
        body = form;
        delete mergedHeaders['Content-Type'];
        delete mergedHeaders['content-type'];
      }

      const response = await fetch(request.url, {
        method: request.method ?? 'GET',
        // Only send OkHttp CookieJar cookies to trusted VGen hosts, never third-party APIs.
        credentials: isVGenOrigin ? 'include' : 'omit',
        headers: mergedHeaders,
        body,
        signal: controller.signal,
      });

      const headers: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        headers[key.toLowerCase()] = value;
      });

      return {
        status: response.status,
        headers,
        text: () => response.text(),
        json: <T = unknown>() => response.json() as Promise<T>,
      };
    } finally {
      clearTimeout(timer);
      request.signal?.removeEventListener?.('abort', onExternalAbort);
    }
  }
}
