import { isVideoMediaUrl } from '@vgen/sdk';
import { Image as ExpoImage } from 'expo-image';
import React, { useCallback, useEffect, useState } from 'react';
import { Image as RNImage, StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { AutoplayVideo } from './AutoplayVideo';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const GRAIN_TILE = require('../../assets/grain.png');

const TARGET_RATIO = 16 / 9;
const RATIO_TOLERANCE = 0.06;

function ratioDiffersFrom16x9(width?: number, height?: number): boolean {
  if (!width || !height || width <= 0 || height <= 0) return false;
  return Math.abs(width / height - TARGET_RATIO) > RATIO_TOLERANCE;
}

interface ServiceThumbnailProps {
  readonly uri: string;
  readonly isVideo?: boolean;
  readonly posterUrl?: string | null;
  readonly dominantColor?: string | null;
  readonly width?: number;
  readonly height?: number;
  readonly recyclingKey?: string;
  readonly viewabilityKey?: string;
  readonly videoActive?: boolean;
  readonly blur?: boolean;
  readonly autoplay?: boolean;
}

/**
 * Renders a 16:9 service thumbnail with `contentFit="contain"` (supports static images,
 * animated GIF/WebP, and autoplaying `.webm`/`.mp4` videos).
 * Whenever the media's natural aspect ratio differs from 16:9, displays a film-grain
 * textured backdrop tinted with the media's principal color.
 */
export const ServiceThumbnail = React.memo(function ServiceThumbnail({
  uri,
  isVideo,
  posterUrl,
  dominantColor,
  width,
  height,
  recyclingKey,
  viewabilityKey,
  videoActive = true,
  blur = false,
  autoplay = true,
}: ServiceThumbnailProps) {
  const { palette } = useTheme();
  const videoMode = isVideo ?? isVideoMediaUrl(uri);
  const initialDiffers = ratioDiffersFrom16x9(width, height);
  const [needsBackdrop, setNeedsBackdrop] = useState(initialDiffers);

  useEffect(() => {
    setNeedsBackdrop(ratioDiffersFrom16x9(width, height));
  }, [uri, width, height]);

  const handleDimensions = useCallback((w: number, h: number) => {
    const differs = ratioDiffersFrom16x9(w, h);
    setNeedsBackdrop((prev) => (prev === differs ? prev : differs));
  }, []);

  const showGrainBackdrop = needsBackdrop && !blur;
  const ambientUri = videoMode ? posterUrl : uri;

  return (
    <View style={styles.root}>
      {showGrainBackdrop && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {dominantColor ? (
            /* Zero-GPU-blur principal color from VGen colourPalette */
            <View style={[StyleSheet.absoluteFill, { backgroundColor: dominantColor }]} />
          ) : ambientUri ? (
            /* Fallback: heavy blur + scale blends image into its principal color */
            <ExpoImage
              source={{ uri: ambientUri }}
              style={[styles.ambientColor, { transform: [{ scale: 1.85 }] }]}
              contentFit="cover"
              blurRadius={95}
              cachePolicy="memory-disk"
              allowDownscaling
              recyclingKey={recyclingKey ? `${recyclingKey}-bg` : undefined}
              autoplay={false}
            />
          ) : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.surfaceElevated }]} />
          )}

          {/* Subtle tone balancing scrim so grain & badges remain crisp */}
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: palette.isDark
                  ? 'rgba(14, 15, 24, 0.22)'
                  : 'rgba(255, 255, 255, 0.14)',
              },
            ]}
          />
          {/* Seamless monochrome film-grain texture */}
          <RNImage
            source={GRAIN_TILE}
            resizeMode="repeat"
            style={styles.grainOverlay}
          />
        </View>
      )}

      {videoMode ? (
        <AutoplayVideo
          uri={uri}
          posterUrl={posterUrl}
          dominantColor={dominantColor}
          contentFit={blur ? 'cover' : 'contain'}
          viewabilityKey={viewabilityKey}
          active={videoActive}
          transparent={showGrainBackdrop}
          blur={blur}
          onDimensions={handleDimensions}
        />
      ) : (
        <ExpoImage
          source={{ uri }}
          style={styles.foreground}
          contentFit={blur ? 'cover' : 'contain'}
          blurRadius={blur ? 28 : 0}
          cachePolicy="memory-disk"
          allowDownscaling
          recyclingKey={recyclingKey}
          autoplay={autoplay}
          transition={120}
          onLoad={(e) => {
            handleDimensions(e.source.width, e.source.height);
          }}
        />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  root: {
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    position: 'relative',
  },
  ambientColor: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  grainOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
    opacity: 0.34,
  },
  foreground: {
    width: '100%',
    height: '100%',
  },
});
