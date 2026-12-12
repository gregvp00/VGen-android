import { vgenUrls } from '../config/routes';
import type { AbortSignalLike, ResilientTransport } from '../core/transport';
import type { ArtistDirectoryCard, AvailabilityStatus, CursorPage } from '../schemas/common';
import { fetchShowcaseFeed, type FeedSort } from './discoverability';

export interface ArtistDirectoryParams {
  readonly sort?: FeedSort;
  readonly verifiedOnly?: boolean;
  readonly openOnly?: boolean;
  readonly tag?: string | null;
  readonly cursor?: string | null;
  readonly signal?: AbortSignalLike;
}

/**
 * Builds a paginated Artists+ discovery directory by deduplicating live creators
 * surfaced by VGen's discoverability showcase feeds (same data stream backing `/artists`).
 */
export async function fetchArtistDirectory(
  transport: ResilientTransport,
  params: ArtistDirectoryParams = {},
): Promise<CursorPage<ArtistDirectoryCard>> {
  const feed = await fetchShowcaseFeed(transport, {
    sort: params.sort ?? 'trending',
    cursor: params.cursor,
    showOnlyVerified: params.verifiedOnly ?? true,
    showOnlyCommissions: false,
    availability: params.openOnly ? 'OPEN' : null,
    tag: params.tag,
    signal: params.signal,
  });

  const byHandle = new Map<
    string,
    {
      card: ArtistDirectoryCard;
      tags: Set<string>;
      titles: string[];
    }
  >();

  for (const item of feed.items) {
    const key = item.artist.handle.toLowerCase();
    if (!key || key === 'unknown') continue;

    const existing = byHandle.get(key);
    if (!existing) {
      const tags = new Set<string>(item.tags.slice(0, 6));
      byHandle.set(key, {
        card: {
          artist: item.artist,
          bannerUrl: null,
          featuredArtworkUrl:
            item.media.kind === 'video'
              ? item.media.url
              : (item.media.thumbnailUrl ?? item.media.url),
          featuredArtworkWidth: item.media.width,
          featuredArtworkHeight: item.media.height,
          featuredArtworkMature: item.isMature,
          availability: item.availability,
          tags: Array.from(tags),
          totalLikes: item.likeCount,
          sampleTitles: [item.title],
          canonicalUrl: vgenUrls.canonicalArtist(item.artist.handle),
        },
        tags,
        titles: [item.title],
      });
    } else {
      for (const t of item.tags) {
        if (existing.tags.size < 6) existing.tags.add(t);
      }
      if (existing.titles.length < 3) {
        existing.titles.push(item.title);
      }
      const nextAvailability: AvailabilityStatus =
        existing.card.availability === 'OPEN' || item.availability === 'OPEN'
          ? 'OPEN'
          : existing.card.availability;
      existing.card = {
        ...existing.card,
        availability: nextAvailability,
        tags: Array.from(existing.tags),
        totalLikes: existing.card.totalLikes + item.likeCount,
        sampleTitles: [...existing.titles],
      };
    }
  }

  return {
    items: Array.from(byHandle.values()).map((entry) => entry.card),
    nextCursor: feed.nextCursor,
    hasMore: feed.hasMore,
    source: feed.source,
  };
}
