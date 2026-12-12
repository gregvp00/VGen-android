export type VGenErrorCode =
  | 'NETWORK_ERROR'
  | 'RATE_LIMIT'
  | 'BOT_CHALLENGE'
  | 'PARSE_DRIFT'
  | 'AUTH_REQUIRED'
  | 'NOT_FOUND'
  | 'HTTP_ERROR';

export interface VGenErrorOptions {
  readonly code: VGenErrorCode;
  readonly message: string;
  readonly status?: number;
  readonly url?: string;
  readonly canonicalUrl?: string;
  readonly retryAfterMs?: number;
  readonly parser?: string;
  readonly fieldPath?: string;
  readonly cause?: unknown;
}

export class VGenError extends Error {
  readonly code: VGenErrorCode;
  readonly status?: number;
  readonly url?: string;
  readonly canonicalUrl?: string;
  readonly retryAfterMs?: number;
  readonly parser?: string;
  readonly fieldPath?: string;
  override readonly cause?: unknown;

  constructor(options: VGenErrorOptions) {
    super(options.message);
    this.name = 'VGenError';
    this.code = options.code;
    this.status = options.status;
    this.url = options.url;
    this.canonicalUrl = options.canonicalUrl;
    this.retryAfterMs = options.retryAfterMs;
    this.parser = options.parser;
    this.fieldPath = options.fieldPath;
    this.cause = options.cause;
  }
}

export function isVGenError(error: unknown): error is VGenError {
  return error instanceof VGenError;
}

const BOT_CHALLENGE_MARKERS = [
  'cf-browser-verification',
  'challenge-platform',
  'just a moment...',
  'attention required! | cloudflare',
  'verify you are human',
  'g-recaptcha-response',
  'turnstile/v0/api.js',
  'px-captcha',
];

/**
 * Heuristic check for HTML responses gated by an anti-bot or CAPTCHA wall.
 * Note: VGen loads recaptcha.net script tags on normal pages, so we only flag
 * explicit challenge interstitials rather than normal SSR pages.
 */
export function isBotChallengeHtml(status: number, html: string): boolean {
  const lower = html.toLowerCase();
  if (status === 403 || status === 503 || status === 429) {
    if (BOT_CHALLENGE_MARKERS.some((marker) => lower.includes(marker))) {
      return true;
    }
  }
  const hasTitleChallenge =
    lower.includes('<title>just a moment') ||
    lower.includes('<title>attention required') ||
    lower.includes('id="challenge-running"') ||
    lower.includes('id="cf-challenge-running"');
  return hasTitleChallenge;
}
