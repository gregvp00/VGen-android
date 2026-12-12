import { VGEN_HOSTS } from '../config/hosts';
import type { MediaAsset } from '../schemas/common';

/**
 * Resolves relative VGen storage keys or protocol-relative URLs to absolute HTTPS URLs.
 */
export function resolveVGenMediaUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('https://')) {
    return trimmed;
  }
  if (trimmed.startsWith('http://')) {
    return `https://${trimmed.slice('http://'.length)}`;
  }
  if (trimmed.startsWith('//')) {
    return `https:${trimmed}`;
  }
  // Reject non-HTTP(S) URI schemes such as javascript:, data:, file:, intent:
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return null;
  }
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('uploads/')) {
    const clean = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    return `${VGEN_HOSTS.storage}${clean}`;
  }
  if (trimmed.startsWith('/')) {
    return `${VGEN_HOSTS.web}${trimmed}`;
  }
  // Bare storage key (e.g. "uploads/..." or "<uuid>/avatars/...")
  return `${VGEN_HOSTS.storage}/uploads/${trimmed}`;
}

export function extractYouTubeId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
  ];
  for (const regex of patterns) {
    const match = url.match(regex);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function isVideoMediaUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  return /\.(webm|mp4|mov|m4v)(\?|#|$)/i.test(trimmed) || /\/video\//i.test(trimmed);
}

export function toMediaAsset(
  rawUrl: string | null | undefined,
  options?: {
    alt?: string;
    width?: number;
    height?: number;
    isMature?: boolean;
    thumbnailUrl?: string | null;
    mediaType?: string | null;
    dominantColor?: string | null;
  },
): MediaAsset | null {
  const url = resolveVGenMediaUrl(rawUrl);
  if (!url) return null;

  const ytId = extractYouTubeId(url);
  if (ytId) {
    return {
      url,
      thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
      kind: 'youtube',
      dominantColor: options?.dominantColor ?? undefined,
      alt: options?.alt,
      isMature: options?.isMature,
    };
  }

  const normalizedType = options?.mediaType?.toUpperCase() ?? '';
  const isVideo =
    normalizedType === 'ANIMATED_IMAGE' ||
    normalizedType === 'VIDEO' ||
    isVideoMediaUrl(url);

  const resolvedThumb = resolveVGenMediaUrl(options?.thumbnailUrl);
  const safeThumb =
    resolvedThumb && resolvedThumb !== url && !isVideoMediaUrl(resolvedThumb)
      ? resolvedThumb
      : undefined;

  return {
    url,
    thumbnailUrl: safeThumb,
    kind: isVideo ? 'video' : 'image',
    width: options?.width,
    height: options?.height,
    dominantColor: options?.dominantColor ?? undefined,
    alt: options?.alt,
    isMature: options?.isMature,
  };
}
