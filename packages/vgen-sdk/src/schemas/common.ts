import { z } from 'zod';
import type { Money } from '../core/currency';

export type AvailabilityStatus = 'OPEN' | 'WAITLIST' | 'CLOSED' | 'UNKNOWN';

export type ArtistBadge =
  | 'VERIFIED'
  | 'STAR_SELLER'
  | 'STUDIO'
  | 'EARLY_BIRD'
  | 'BETA'
  | 'TOP_SELLER'
  | 'STAFF';

export type MediaKind = 'image' | 'video' | 'youtube';

export interface MediaAsset {
  readonly url: string;
  readonly thumbnailUrl?: string;
  readonly kind: MediaKind;
  readonly width?: number;
  readonly height?: number;
  readonly dominantColor?: string;
  readonly alt?: string;
  readonly isMature?: boolean;
}

export interface ArtistSummary {
  readonly handle: string;
  readonly displayName: string;
  readonly avatarUrl: string | null;
  readonly badges: readonly ArtistBadge[];
  readonly isVerified: boolean;
  readonly isStarSeller: boolean;
  readonly isStudio: boolean;
  readonly availability?: AvailabilityStatus;
}

export interface RatingSummary {
  readonly average: number;
  readonly count: number;
}

export interface CursorPage<T> {
  readonly items: readonly T[];
  readonly nextCursor: string | null;
  readonly hasMore: boolean;
  readonly totalEstimate?: number;
  readonly source: 'api' | 'rsc' | 'html';
}

export interface ShowcaseCard {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly artist: ArtistSummary;
  readonly media: MediaAsset;
  readonly availability: AvailabilityStatus;
  readonly slotCount?: number;
  readonly likeCount: number;
  readonly isMature: boolean;
  readonly tags: readonly string[];
  readonly canonicalUrl: string;
  readonly linkedServiceUrl?: string | null;
}

export interface ServiceCard {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly artist: ArtistSummary;
  readonly media: readonly MediaAsset[];
  readonly availability: AvailabilityStatus;
  readonly price: Money | null;
  readonly originalPrice?: Money | null;
  readonly discountPercent?: number | null;
  readonly isOnSale: boolean;
  readonly isInstantOrder: boolean;
  readonly rating: RatingSummary | null;
  readonly categorySlug?: string | null;
  readonly isMature: boolean;
  readonly canonicalUrl: string;
}

export interface ServiceTierOption {
  readonly id: string;
  readonly name: string;
  readonly description?: string | null;
  readonly price: Money | null;
}

export interface LicenseOption {
  readonly key: string;
  readonly label: string;
  readonly isEnabled: boolean;
  readonly isExtraCost: boolean;
  readonly percentIncrease?: number | null;
  readonly priceIncrease?: Money | null;
}

export interface ServiceDetail extends ServiceCard {
  readonly description: string;
  readonly turnaroundText?: string | null;
  readonly slotsAvailable?: number | null;
  readonly waitlistAvailable?: boolean;
  readonly commercialUseIncluded?: boolean | null;
  readonly tiers: readonly ServiceTierOption[];
  readonly licenses: readonly LicenseOption[];
  readonly tags: readonly string[];
  readonly termsSummary?: string | null;
}

export interface ProductCard {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly seller: ArtistSummary;
  readonly media: readonly MediaAsset[];
  readonly price: Money | null;
  readonly originalPrice?: Money | null;
  readonly discountPercent?: number | null;
  readonly isOnSale: boolean;
  readonly soldCount: number;
  readonly rating: RatingSummary | null;
  readonly categorySlug?: string | null;
  readonly isMature: boolean;
  readonly canonicalUrl: string;
}

export interface ProductDetail extends ProductCard {
  readonly description: string;
  readonly licenseSummary?: string | null;
  readonly licenses: readonly LicenseOption[];
  readonly termsSummary?: string | null;
  readonly tags: readonly string[];
  readonly fileHighlights: readonly string[];
}

export interface ArtistDirectoryCard {
  readonly artist: ArtistSummary;
  readonly bannerUrl: string | null;
  readonly featuredArtworkUrl: string | null;
  readonly featuredArtworkWidth?: number;
  readonly featuredArtworkHeight?: number;
  readonly featuredArtworkMature: boolean;
  readonly availability: AvailabilityStatus;
  readonly tags: readonly string[];
  readonly totalLikes: number;
  readonly sampleTitles: readonly string[];
  readonly canonicalUrl: string;
}

export interface ArtistSocialLink {
  readonly platform: string;
  readonly url: string;
  readonly label: string;
}

export interface WorkQueueItem {
  readonly id: string;
  readonly title: string;
  readonly status: string;
  readonly serviceTitle?: string | null;
  readonly updatedAt?: string | null;
}

export interface ArtistReview {
  readonly id: string;
  readonly authorName: string;
  readonly authorAvatarUrl?: string | null;
  readonly rating: number;
  readonly comment: string;
  readonly serviceTitle?: string | null;
  readonly createdAt?: string | null;
  readonly highlightImageUrl?: string | null;
  readonly highlightImageWidth?: number;
  readonly highlightImageHeight?: number;
  readonly highlightIsMature?: boolean;
  readonly highlightShowcaseId?: string | null;
}

export interface ArtistProfile {
  readonly handle: string;
  readonly displayName: string;
  readonly bio: string;
  readonly avatarUrl: string | null;
  readonly bannerUrl: string | null;
  readonly localTimeZone?: string | null;
  readonly availability: AvailabilityStatus;
  readonly badges: readonly ArtistBadge[];
  readonly isVerified: boolean;
  readonly isStarSeller: boolean;
  readonly isStudio: boolean;
  readonly rating: RatingSummary | null;
  readonly followerCount?: number | null;
  readonly completedCommissions?: number | null;
  readonly socials: readonly ArtistSocialLink[];
  readonly services: readonly ServiceCard[];
  readonly products: readonly ProductCard[];
  readonly showcases: readonly ShowcaseCard[];
  readonly queue: readonly WorkQueueItem[];
  readonly reviews: readonly ArtistReview[];
  readonly termsOfService?: string | null;
  readonly canonicalUrl: string;
}

export interface ShowcaseDetail extends ShowcaseCard {
  readonly description: string;
  readonly gallery: readonly MediaAsset[];
  readonly createdAt?: string | null;
}

export interface HomeSnapshot {
  readonly featuredServices: readonly ServiceCard[];
  readonly featuredProducts: readonly ProductCard[];
  readonly initialShowcases: readonly ShowcaseCard[];
  readonly source: 'api' | 'rsc' | 'html';
}

export interface SearchResults {
  readonly query: string;
  readonly services: readonly ServiceCard[];
  readonly products: readonly ProductCard[];
  readonly artists: readonly ArtistSummary[];
  readonly showcases: readonly ShowcaseCard[];
  readonly source: 'api' | 'rsc' | 'html';
}

export const AvailabilitySchema = z
  .string()
  .optional()
  .transform((val): AvailabilityStatus => {
    const upper = (val ?? '').toUpperCase();
    if (upper.includes('OPEN')) return 'OPEN';
    if (upper.includes('WAIT')) return 'WAITLIST';
    if (upper.includes('CLOSE')) return 'CLOSED';
    return 'UNKNOWN';
  });
