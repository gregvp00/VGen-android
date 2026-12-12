import { isVideoMediaUrl, type MediaAsset } from '@vgen/sdk';
import { Ionicons } from '@expo/vector-icons';
import { Image, type ImageLoadEventData } from 'expo-image';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { RADIUS } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { openInVGenBrowser } from '../utils/openWeb';
import { AutoplayVideo } from './AutoplayVideo';

interface MediaCarouselProps {
  readonly media: readonly MediaAsset[];
  readonly height?: number;
  readonly variableHeight?: boolean;
  readonly minHeight?: number;
  readonly maxHeight?: number;
  readonly contentFit?: 'cover' | 'contain';
  readonly backgroundColor?: string;
  readonly shouldBlur?: boolean;
  readonly onRevealMature?: () => void;
}

export const MediaCarousel = React.memo(function MediaCarousel({
  media,
  height = 280,
  variableHeight = false,
  minHeight = 200,
  maxHeight = 560,
  contentFit = 'cover',
  backgroundColor,
  shouldBlur = false,
  onRevealMature,
}: MediaCarouselProps) {
  const { width } = useWindowDimensions();
  const { palette } = useTheme();
  const [activeIndex, setActiveIndex] = useState(0);
  const [measuredRatios, setMeasuredRatios] = useState<Record<number, number>>({});

  useEffect(() => {
    setActiveIndex(0);
    setMeasuredRatios({});
  }, [media]);

  const recordRatio = useCallback((idx: number, w: number, h: number) => {
    if (w > 0 && h > 0) {
      const nextRatio = w / h;
      setMeasuredRatios((prev) => {
        const existing = prev[idx];
        if (existing && Math.abs(existing - nextRatio) < 0.01) return prev;
        return { ...prev, [idx]: nextRatio };
      });
    }
  }, []);

  const handleImageLoad = useCallback(
    (idx: number, e: ImageLoadEventData) => {
      const w = e.source?.width;
      const h = e.source?.height;
      if (w && h) {
        recordRatio(idx, w, h);
      }
    },
    [recordRatio],
  );

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const idx = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width));
      if (idx >= 0 && idx < media.length) {
        setActiveIndex((prev) => (prev === idx ? prev : idx));
      }
    },
    [width, media.length],
  );

  if (media.length === 0) return null;

  const getSlideHeight = (idx: number): number => {
    if (!variableHeight) return height;
    const asset = media[idx];
    const ratio =
      measuredRatios[idx] ??
      (asset?.width && asset?.height ? asset.width / asset.height : undefined);
    if (!ratio || !Number.isFinite(ratio) || ratio <= 0) {
      return height;
    }
    return Math.round(Math.max(minHeight, Math.min(maxHeight, width / ratio)));
  };

  const activeHeight = getSlideHeight(activeIndex);
  const effectiveFit = variableHeight ? 'contain' : contentFit;

  return (
    <View style={[styles.wrap, { height: activeHeight }]}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleScroll}
        scrollEventThrottle={16}
        style={{ height: activeHeight }}
      >
        {media.map((asset, idx) => {
          const isVideo = asset.kind === 'video' || isVideoMediaUrl(asset.url);
          const isNearActive = Math.abs(idx - activeIndex) <= 1;
          const slideBg = backgroundColor ?? asset.dominantColor ?? palette.surfaceElevated;
          const isInteractiveSlide = shouldBlur || asset.kind === 'youtube';

          const slideContent = (
            <>
              {asset.url ? (
                isVideo ? (
                  isNearActive ? (
                    <AutoplayVideo
                      uri={asset.url}
                      posterUrl={asset.thumbnailUrl}
                      dominantColor={asset.dominantColor}
                      contentFit={effectiveFit}
                      active={idx === activeIndex}
                      priority="high"
                      showControls
                      blur={shouldBlur}
                      onDimensions={(w, h) => recordRatio(idx, w, h)}
                    />
                  ) : (
                    <View style={[styles.image, { backgroundColor: slideBg }]} />
                  )
                ) : (
                  <Image
                    source={{ uri: asset.thumbnailUrl ?? asset.url }}
                    style={styles.image}
                    contentFit={effectiveFit}
                    cachePolicy="memory-disk"
                    autoplay
                    blurRadius={shouldBlur ? 32 : 0}
                    onLoad={(e) => handleImageLoad(idx, e)}
                  />
                )
              ) : null}

              {asset.kind === 'youtube' && !shouldBlur && (
                <View style={styles.playOverlay}>
                  <Ionicons name="play-circle" size={56} color="#FFFFFF" />
                </View>
              )}

              {shouldBlur && (
                <View style={[styles.matureGate, { backgroundColor: palette.overlay }]}>
                  <Ionicons name="eye-off-outline" size={30} color="#FFFFFF" />
                  <Text style={styles.matureTitle}>Mature Content (18+)</Text>
                  <Text style={styles.matureSub}>Tap to reveal</Text>
                </View>
              )}
            </>
          );

          if (isInteractiveSlide) {
            return (
              <Pressable
                key={`${asset.url}-${idx}`}
                onPress={() => {
                  if (shouldBlur) {
                    onRevealMature?.();
                  } else if (asset.kind === 'youtube') {
                    openInVGenBrowser(asset.url);
                  }
                }}
                style={[
                  styles.slide,
                  {
                    width,
                    height: activeHeight,
                    backgroundColor: slideBg,
                  },
                ]}
              >
                {slideContent}
              </Pressable>
            );
          }

          return (
            <View
              key={`${asset.url}-${idx}`}
              style={[
                styles.slide,
                {
                  width,
                  height: activeHeight,
                  backgroundColor: slideBg,
                },
              ]}
            >
              {slideContent}
            </View>
          );
        })}
      </ScrollView>

      {media.length > 1 && (
        <>
          <View style={styles.counterBadge} pointerEvents="none">
            <Text style={styles.counterText}>
              {activeIndex + 1} / {media.length}
            </Text>
          </View>
          <View style={styles.dotsRow} pointerEvents="none">
            {media.slice(0, 10).map((_, idx) => (
              <View
                key={idx}
                style={[
                  styles.dot,
                  {
                    backgroundColor:
                      idx === activeIndex ? palette.accent : 'rgba(255,255,255,0.45)',
                    width: idx === activeIndex ? 16 : 6,
                  },
                ]}
              />
            ))}
          </View>
        </>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { position: 'relative', width: '100%' },
  slide: { position: 'relative' },
  image: { width: '100%', height: '100%' },
  playOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  matureGate: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  matureTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  matureSub: { color: '#CBD5E1', fontSize: 12 },
  counterBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(15, 16, 26, 0.78)',
  },
  counterText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  dotsRow: {
    position: 'absolute',
    bottom: 10,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    height: 6,
    borderRadius: RADIUS.pill,
  },
});
