import { isVideoMediaUrl, type ProductCard, type ServiceCard, type ShowcaseCard } from '@vgen/sdk';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePreferences } from '../store/preferences';
import { RADIUS, SPACING } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { AutoplayVideo } from './AutoplayVideo';
import { useVGenSavedLists } from './SavedListPickerProvider';
import { ServiceThumbnail } from './ServiceThumbnail';
import { ArtistBadgeRow, AvailabilityPill, SalePill } from './StatusPill';

interface ServiceCardProps {
  readonly item: ServiceCard;
  readonly priceLabel: string;
  readonly originalPriceLabel?: string | null;
  readonly compact?: boolean;
  readonly viewabilityKey?: string;
  readonly videoActive?: boolean;
  readonly onPress?: () => void;
  readonly onPressItem?: (item: ServiceCard) => void;
  readonly onPressArtist?: () => void;
  readonly onPressArtistHandle?: (handle: string) => void;
}

export const ServiceCardView = React.memo(function ServiceCardView({
  item,
  priceLabel,
  originalPriceLabel,
  compact = false,
  viewabilityKey,
  videoActive = true,
  onPress,
  onPressItem,
  onPressArtist,
  onPressArtistHandle,
}: ServiceCardProps) {
  const { palette } = useTheme();
  const { showMature } = usePreferences();
  const { isItemSaved, openSaveToList } = useVGenSavedLists();
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    setRevealed(false);
  }, [item.id]);

  const primaryMedia = item.media[0];
  const isVideo = Boolean(
    primaryMedia && (primaryMedia.kind === 'video' || isVideoMediaUrl(primaryMedia.url)),
  );
  const mediaUri = isVideo
    ? (primaryMedia?.url ?? null)
    : (primaryMedia?.thumbnailUrl ?? primaryMedia?.url ?? null);
  const shouldBlur = item.isMature && !showMature && !revealed;
  const saved = isItemSaved('service', item.id);

  const handlePress = useCallback(() => {
    if (onPressItem) onPressItem(item);
    else onPress?.();
  }, [item, onPress, onPressItem]);

  const handlePressArtist = useCallback(() => {
    if (onPressArtistHandle) onPressArtistHandle(item.artist.handle);
    else if (onPressArtist) onPressArtist();
    else handlePress();
  }, [handlePress, item.artist.handle, onPressArtist, onPressArtistHandle]);

  const handleToggleBookmark = useCallback(() => {
    openSaveToList({
      kind: 'service',
      itemId: item.id,
      title: item.title,
      imageUrl: mediaUri,
    });
  }, [item.id, item.title, mediaUri, openSaveToList]);

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [
        styles.card,
        styles.serviceCard,
        compact && styles.compactCard,
        {
          backgroundColor: palette.surface,
          borderColor: palette.border,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      <View style={[styles.mediaBox, { backgroundColor: palette.surfaceElevated }]}>
        {mediaUri ? (
          <ServiceThumbnail
            uri={mediaUri}
            isVideo={isVideo}
            posterUrl={primaryMedia?.thumbnailUrl}
            dominantColor={primaryMedia?.dominantColor}
            width={primaryMedia?.width}
            height={primaryMedia?.height}
            recyclingKey={item.id}
            viewabilityKey={viewabilityKey}
            videoActive={videoActive}
            blur={shouldBlur}
          />
        ) : (
          <View style={styles.mediaPlaceholder}>
            <Ionicons name="image-outline" size={28} color={palette.textMuted} />
          </View>
        )}

        {primaryMedia?.kind === 'youtube' && !shouldBlur && (
          <View style={styles.playOverlay}>
            <Ionicons name="play-circle" size={38} color="#FFFFFF" />
          </View>
        )}

        {shouldBlur && (
          <Pressable
            onPress={() => setRevealed(true)}
            style={[styles.matureOverlay, { backgroundColor: palette.overlay }]}
          >
            <Ionicons name="eye-off-outline" size={20} color="#FFFFFF" />
            <Text style={styles.matureText}>Mature 18+</Text>
            <Text style={styles.matureSubtext}>Tap to reveal</Text>
          </Pressable>
        )}

        <View style={styles.topLeftOverlay}>
          <AvailabilityPill status={item.availability} />
        </View>

        <Pressable
          hitSlop={8}
          onPress={handleToggleBookmark}
          style={[styles.bookmarkBtn, { backgroundColor: 'rgba(20, 21, 31, 0.72)' }]}
        >
          <Ionicons
            name={saved ? 'bookmark' : 'bookmark-outline'}
            size={16}
            color={saved ? palette.accent : '#FFFFFF'}
          />
        </Pressable>

        {item.isOnSale && (
          <View style={styles.bottomRightOverlay}>
            <SalePill discountPercent={item.discountPercent} />
          </View>
        )}
      </View>

      <View style={styles.body}>
        <Text numberOfLines={2} style={[styles.title, { color: palette.text }]}>
          {item.title}
        </Text>

        <Pressable onPress={handlePressArtist} style={styles.artistRow} hitSlop={4}>
          {item.artist.avatarUrl ? (
            <Image
              source={{ uri: item.artist.avatarUrl }}
              style={styles.avatar}
              contentFit="cover"
              cachePolicy="memory-disk"
              allowDownscaling
            />
          ) : (
            <View style={[styles.avatar, { backgroundColor: palette.surfaceElevated }]} />
          )}
          <Text numberOfLines={1} style={[styles.artistName, { color: palette.textSecondary }]}>
            {item.artist.displayName}
          </Text>
          <ArtistBadgeRow artist={item.artist} />
        </Pressable>

        <View style={styles.footerRow}>
          <View style={styles.priceGroup}>
            <Text
              style={[
                styles.price,
                { color: item.isOnSale && originalPriceLabel ? palette.saleBg : palette.text },
              ]}
            >
              {priceLabel}
            </Text>
            {originalPriceLabel && (
              <Text style={[styles.strikePrice, { color: palette.textMuted }]}>
                {originalPriceLabel}
              </Text>
            )}
          </View>
          {item.rating && (
            <View style={styles.ratingRow}>
              <Ionicons name="star" size={12} color="#FBBF24" />
              <Text style={[styles.ratingText, { color: palette.textSecondary }]}>
                {item.rating.average.toFixed(1)} ({item.rating.count})
              </Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
});

interface ProductCardProps {
  readonly item: ProductCard;
  readonly priceLabel: string;
  readonly originalPriceLabel?: string | null;
  readonly compact?: boolean;
  readonly viewabilityKey?: string;
  readonly videoActive?: boolean;
  readonly onPress?: () => void;
  readonly onPressItem?: (item: ProductCard) => void;
  readonly onPressSeller?: () => void;
  readonly onPressSellerHandle?: (handle: string) => void;
}

export const ProductCardView = React.memo(function ProductCardView({
  item,
  priceLabel,
  originalPriceLabel,
  compact = false,
  viewabilityKey,
  videoActive = true,
  onPress,
  onPressItem,
  onPressSeller,
  onPressSellerHandle,
}: ProductCardProps) {
  const { palette } = useTheme();
  const { showMature } = usePreferences();
  const { isItemSaved, openSaveToList } = useVGenSavedLists();
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    setRevealed(false);
  }, [item.id]);

  const primaryMedia = item.media[0];
  const isVideo = Boolean(
    primaryMedia && (primaryMedia.kind === 'video' || isVideoMediaUrl(primaryMedia.url)),
  );
  const mediaUri = isVideo
    ? (primaryMedia?.url ?? null)
    : (primaryMedia?.thumbnailUrl ?? primaryMedia?.url ?? null);
  const shouldBlur = item.isMature && !showMature && !revealed;
  const saved = isItemSaved('product', item.id);

  const handlePress = useCallback(() => {
    if (onPressItem) onPressItem(item);
    else onPress?.();
  }, [item, onPress, onPressItem]);

  const handlePressSeller = useCallback(() => {
    if (onPressSellerHandle) onPressSellerHandle(item.seller.handle);
    else if (onPressSeller) onPressSeller();
    else handlePress();
  }, [handlePress, item.seller.handle, onPressSeller, onPressSellerHandle]);

  const handleToggleBookmark = useCallback(() => {
    openSaveToList({
      kind: 'product',
      itemId: item.id,
      title: item.title,
      imageUrl: mediaUri,
    });
  }, [item.id, item.title, mediaUri, openSaveToList]);

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [
        styles.card,
        compact && styles.compactCard,
        {
          backgroundColor: palette.surface,
          borderColor: palette.border,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      <View style={[styles.productMediaBox, { backgroundColor: palette.surfaceElevated }]}>
        {mediaUri ? (
          isVideo ? (
            <AutoplayVideo
              uri={mediaUri}
              posterUrl={primaryMedia?.thumbnailUrl}
              dominantColor={primaryMedia?.dominantColor}
              contentFit="cover"
              viewabilityKey={viewabilityKey}
              active={videoActive}
              blur={shouldBlur}
            />
          ) : (
            <Image
              source={{ uri: mediaUri }}
              style={styles.mediaImage}
              contentFit="cover"
              cachePolicy="memory-disk"
              allowDownscaling
              autoplay
              blurRadius={shouldBlur ? 28 : 0}
              recyclingKey={item.id}
              transition={120}
            />
          )
        ) : (
          <View style={styles.mediaPlaceholder}>
            <Ionicons name="bag-outline" size={28} color={palette.textMuted} />
          </View>
        )}

        {shouldBlur && (
          <Pressable
            onPress={() => setRevealed(true)}
            style={[styles.matureOverlay, { backgroundColor: palette.overlay }]}
          >
            <Ionicons name="eye-off-outline" size={20} color="#FFFFFF" />
            <Text style={styles.matureText}>Mature 18+</Text>
          </Pressable>
        )}

        {item.isOnSale && (
          <View style={styles.topLeftOverlay}>
            <SalePill discountPercent={item.discountPercent} />
          </View>
        )}

        <Pressable
          hitSlop={8}
          onPress={handleToggleBookmark}
          style={[styles.bookmarkBtn, { backgroundColor: 'rgba(20, 21, 31, 0.72)' }]}
        >
          <Ionicons
            name={saved ? 'bookmark' : 'bookmark-outline'}
            size={16}
            color={saved ? palette.accent : '#FFFFFF'}
          />
        </Pressable>
      </View>

      <View style={styles.body}>
        <Text numberOfLines={2} style={[styles.title, { color: palette.text }]}>
          {item.title}
        </Text>

        <Pressable onPress={handlePressSeller} style={styles.artistRow} hitSlop={4}>
          {item.seller.avatarUrl ? (
            <Image
              source={{ uri: item.seller.avatarUrl }}
              style={styles.avatar}
              contentFit="cover"
              cachePolicy="memory-disk"
              allowDownscaling
            />
          ) : (
            <View style={[styles.avatar, { backgroundColor: palette.surfaceElevated }]} />
          )}
          <Text numberOfLines={1} style={[styles.artistName, { color: palette.textSecondary }]}>
            {item.seller.displayName}
          </Text>
          <ArtistBadgeRow artist={item.seller} />
        </Pressable>

        <View style={styles.footerRow}>
          <View style={styles.priceGroup}>
            <Text
              style={[
                styles.price,
                { color: item.isOnSale && originalPriceLabel ? palette.saleBg : palette.text },
              ]}
            >
              {priceLabel}
            </Text>
            {originalPriceLabel && (
              <Text style={[styles.strikePrice, { color: palette.textMuted }]}>
                {originalPriceLabel}
              </Text>
            )}
          </View>
          {item.rating ? (
            <View style={styles.ratingRow}>
              <Ionicons name="star" size={12} color="#FBBF24" />
              <Text style={[styles.ratingText, { color: palette.textSecondary }]}>
                {item.rating.average.toFixed(1)} ({item.rating.count})
              </Text>
            </View>
          ) : item.soldCount > 0 ? (
            <Text style={[styles.ratingText, { color: palette.textMuted }]}>
              {item.soldCount} sold
            </Text>
          ) : null}
        </View>
        {item.rating && item.soldCount > 0 && (
          <Text style={[styles.soldMeta, { color: palette.textMuted }]}>
            {item.soldCount} sold
          </Text>
        )}
      </View>
    </Pressable>
  );
});

interface ShowcaseCardProps {
  readonly item: ShowcaseCard;
  readonly viewabilityKey?: string;
  readonly onPress?: () => void;
  readonly onPressItem?: (item: ShowcaseCard) => void;
  readonly onPressArtist?: () => void;
  readonly onPressArtistHandle?: (handle: string) => void;
}

export const ShowcaseCardView = React.memo(function ShowcaseCardView({
  item,
  viewabilityKey,
  onPress,
  onPressItem,
  onPressArtist,
  onPressArtistHandle,
}: ShowcaseCardProps) {
  const { palette } = useTheme();
  const { showMature } = usePreferences();
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    setRevealed(false);
  }, [item.id]);

  const isVideo = item.media.kind === 'video' || isVideoMediaUrl(item.media.url);
  const shouldBlur = item.isMature && !showMature && !revealed;
  const aspectRatio =
    item.media.width && item.media.height
      ? Math.max(0.65, Math.min(1.4, item.media.width / item.media.height))
      : 0.95;

  const handlePress = useCallback(() => {
    if (onPressItem) onPressItem(item);
    else onPress?.();
  }, [item, onPress, onPressItem]);

  const handlePressArtist = useCallback(() => {
    if (onPressArtistHandle) onPressArtistHandle(item.artist.handle);
    else if (onPressArtist) onPressArtist();
    else handlePress();
  }, [handlePress, item.artist.handle, onPressArtist, onPressArtistHandle]);

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [
        styles.showcaseCard,
        {
          backgroundColor: palette.surface,
          borderColor: palette.border,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.showcaseImageWrap,
          { aspectRatio, backgroundColor: item.media.dominantColor ?? palette.surfaceElevated },
        ]}
      >
        {isVideo ? (
          <AutoplayVideo
            uri={item.media.url}
            posterUrl={item.media.thumbnailUrl}
            dominantColor={item.media.dominantColor}
            contentFit="cover"
            viewabilityKey={viewabilityKey}
            blur={shouldBlur}
          />
        ) : (
          <Image
            source={{ uri: item.media.thumbnailUrl ?? item.media.url }}
            style={styles.mediaImage}
            contentFit="cover"
            cachePolicy="memory-disk"
            allowDownscaling
            autoplay
            blurRadius={shouldBlur ? 28 : 0}
            recyclingKey={item.id}
            transition={120}
          />
        )}

        {shouldBlur && (
          <Pressable
            onPress={() => setRevealed(true)}
            style={[styles.matureOverlay, { backgroundColor: palette.overlay }]}
          >
            <Ionicons name="eye-off-outline" size={20} color="#FFFFFF" />
            <Text style={styles.matureText}>Mature content</Text>
            <Text style={styles.matureSubtext}>Show me, I&apos;m 18+</Text>
          </Pressable>
        )}

        <View style={styles.topLeftOverlay}>
          <AvailabilityPill status={item.availability} />
        </View>

        {item.slotCount && item.slotCount > 1 && (
          <View style={styles.countBadge}>
            <Ionicons name="images-outline" size={11} color="#FFFFFF" />
            <Text style={styles.countBadgeText}>{item.slotCount}</Text>
          </View>
        )}
      </View>

      <View style={styles.showcaseBody}>
        <Text numberOfLines={1} style={[styles.showcaseTitle, { color: palette.text }]}>
          {item.title}
        </Text>
        <View style={styles.showcaseMetaRow}>
          <Pressable onPress={handlePressArtist} style={styles.artistRow} hitSlop={4}>
            {item.artist.avatarUrl ? (
              <Image
                source={{ uri: item.artist.avatarUrl }}
                style={styles.smallAvatar}
                contentFit="cover"
                cachePolicy="memory-disk"
                allowDownscaling
              />
            ) : (
              <View style={[styles.smallAvatar, { backgroundColor: palette.surfaceElevated }]} />
            )}
            <Text numberOfLines={1} style={[styles.artistHandle, { color: palette.textSecondary }]}>
              {item.artist.displayName}
            </Text>
          </Pressable>
          <View style={styles.likesRow}>
            <Ionicons name="heart" size={12} color={palette.starSeller} />
            <Text style={[styles.likesText, { color: palette.textMuted }]}>{item.likeCount}</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
    flex: 1,
  },
  serviceCard: {
    borderRadius: RADIUS.md,
  },
  compactCard: {
    width: 224,
    flex: 0,
  },
  mediaBox: {
    aspectRatio: 16 / 9,
    width: '100%',
    position: 'relative',
  },
  productMediaBox: {
    aspectRatio: 1,
    width: '100%',
    position: 'relative',
  },
  mediaImage: {
    width: '100%',
    height: '100%',
  },
  mediaPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  matureOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.sm,
    gap: 4,
  },
  matureText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  matureSubtext: {
    color: '#E2E8F0',
    fontSize: 11,
  },
  topLeftOverlay: {
    position: 'absolute',
    top: 8,
    left: 8,
  },
  bottomRightOverlay: {
    position: 'absolute',
    bottom: 8,
    right: 8,
  },
  bookmarkBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: SPACING.md,
    gap: 6,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 19,
  },
  artistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  avatar: {
    width: 20,
    height: 20,
    borderRadius: RADIUS.pill,
  },
  smallAvatar: {
    width: 18,
    height: 18,
    borderRadius: RADIUS.pill,
  },
  artistName: {
    fontSize: 12,
    fontWeight: '500',
    flexShrink: 1,
  },
  artistHandle: {
    fontSize: 11,
    fontWeight: '500',
    flexShrink: 1,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginTop: 2,
  },
  priceGroup: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 5,
    flexShrink: 1,
  },
  price: {
    fontSize: 14,
    fontWeight: '800',
  },
  strikePrice: {
    fontSize: 11,
    textDecorationLine: 'line-through',
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  ratingText: {
    fontSize: 11,
    fontWeight: '600',
  },
  soldMeta: {
    fontSize: 11,
    marginTop: -2,
  },
  showcaseCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: SPACING.md,
  },
  showcaseImageWrap: {
    width: '100%',
    position: 'relative',
  },
  countBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(15, 16, 26, 0.78)',
  },
  countBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  showcaseBody: {
    padding: 10,
    gap: 6,
  },
  showcaseTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  showcaseMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  likesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  likesText: {
    fontSize: 11,
    fontWeight: '600',
  },
});
