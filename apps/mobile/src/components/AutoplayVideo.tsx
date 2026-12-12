import { Ionicons } from '@expo/vector-icons';
import { Image as ExpoImage } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useVideoPlayer, VideoView, type VideoContentFit, type VideoSource } from 'expo-video';
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useVideoSlot, type VideoSlotPriority } from '../media/videoPool';
import { useIsListItemVisible } from '../media/viewability';
import { RADIUS } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

export interface AutoplayVideoProps {
  readonly uri: string;
  readonly posterUrl?: string | null;
  readonly dominantColor?: string | null;
  readonly contentFit?: VideoContentFit;
  /** Optional key matching the enclosing ListViewabilityProvider's item key. */
  readonly viewabilityKey?: string;
  /** Explicit playback gate (e.g. active carousel slide). Defaults to true. */
  readonly active?: boolean;
  readonly priority?: VideoSlotPriority;
  /** Show mute/unmute + play/pause controls (for detail galleries). */
  readonly showControls?: boolean;
  /** Do not mount or play video when hidden behind mature blur gate. */
  readonly blur?: boolean;
  /** Keep container background transparent so a parent grain backdrop can show around contained videos. */
  readonly transparent?: boolean;
  readonly onDimensions?: (width: number, height: number) => void;
}

/**
 * Pooled, lifecycle-aware autoplaying WebM/MP4 component backed by `expo-video` (ExoPlayer).
 * - Automatically pauses & releases native MediaCodec slots when off-screen, unfocused, or backgrounded.
 * - Uses `surfaceType="textureView"` on Android to prevent SurfaceView clipping/z-order bugs in scrolling lists.
 * - Enables ExoPlayer disk caching (`useCaching: true`) so looping WebM assets stay instant.
 */
export const AutoplayVideo = React.memo(function AutoplayVideo({
  uri,
  posterUrl,
  dominantColor,
  contentFit = 'cover',
  viewabilityKey,
  active = true,
  priority = 'normal',
  showControls = false,
  blur = false,
  transparent = false,
  onDimensions,
}: AutoplayVideoProps) {
  const { palette } = useTheme();
  const [isFocused, setIsFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => setIsFocused(false);
    }, []),
  );
  const isListVisible = useIsListItemVisible(viewabilityKey);
  const instanceId = useId();
  const slotId = `${instanceId}:${uri}`;

  const wantsPlayback = Boolean(uri) && active && isFocused && isListVisible && !blur;
  const hasSlot = useVideoSlot(slotId, wantsPlayback, priority);

  const backdropColor = transparent ? 'transparent' : (dominantColor ?? palette.surfaceElevated);

  return (
    <View style={[styles.root, { backgroundColor: backdropColor }]}>
      {posterUrl ? (
        <ExpoImage
          source={{ uri: posterUrl }}
          style={styles.fill}
          contentFit={contentFit}
          cachePolicy="memory-disk"
          blurRadius={blur ? 28 : 0}
        />
      ) : null}

      {hasSlot ? (
        <ActiveVideoPlayer
          key={uri}
          uri={uri}
          contentFit={contentFit}
          showControls={showControls}
          onDimensions={onDimensions}
        />
      ) : !blur ? (
        <View style={styles.idleBadge} pointerEvents="none">
          <Ionicons name="play" size={10} color="#FFFFFF" />
        </View>
      ) : null}
    </View>
  );
});

interface ActiveVideoPlayerProps {
  readonly uri: string;
  readonly contentFit: VideoContentFit;
  readonly showControls: boolean;
  readonly onDimensions?: (width: number, height: number) => void;
}

function ActiveVideoPlayer({
  uri,
  contentFit,
  showControls,
  onDimensions,
}: ActiveVideoPlayerProps) {
  const [hasFirstFrame, setHasFirstFrame] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isPausedByUser, setIsPausedByUser] = useState(false);
  const [hasAudioTrack, setHasAudioTrack] = useState(false);
  const onDimensionsRef = useRef(onDimensions);
  onDimensionsRef.current = onDimensions;

  const source = useMemo<VideoSource>(
    () => ({
      uri,
      useCaching: true,
    }),
    [uri],
  );

  const player = useVideoPlayer(source, (p) => {
    p.loop = true;
    p.muted = true;
    p.audioMixingMode = 'mixWithOthers';
    p.keepScreenOnWhilePlaying = false;
    p.bufferOptions = {
      preferredForwardBufferDuration: 4,
      minBufferForPlayback: 0.4,
      maxBufferBytes: 4 * 1024 * 1024,
    };
    p.play();
  });

  useEffect(() => {
    const reportSize = (width?: number, height?: number) => {
      if (width && height && width > 0 && height > 0) {
        onDimensionsRef.current?.(width, height);
      }
    };

    const subLoad = player.addListener('sourceLoad', (payload) => {
      setHasError(false);
      if (payload.availableAudioTracks.length > 0) {
        setHasAudioTrack(true);
      }
      const track = payload.availableVideoTracks[0];
      reportSize(track?.size?.width, track?.size?.height);
    });

    const subTrack = player.addListener('videoTrackChange', (payload) => {
      reportSize(payload.videoTrack?.size?.width, payload.videoTrack?.size?.height);
    });

    const subStatus = player.addListener('statusChange', (payload) => {
      if (payload.status === 'error') {
        setHasError(true);
      } else if (payload.status === 'readyToPlay') {
        setHasError(false);
        const track = player.videoTrack ?? player.availableVideoTracks[0];
        reportSize(track?.size?.width, track?.size?.height);
        if (!isPausedByUser && !player.playing) {
          player.play();
        }
      }
    });

    return () => {
      subLoad.remove();
      subTrack.remove();
      subStatus.remove();
    };
  }, [player, isPausedByUser]);

  const handleFirstFrame = useCallback(() => {
    setHasFirstFrame(true);
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      player.muted = next;
      return next;
    });
  }, [player]);

  const togglePlay = useCallback(() => {
    setIsPausedByUser((prev) => {
      const next = !prev;
      if (next) {
        player.pause();
      } else {
        player.play();
      }
      return next;
    });
  }, [player]);

  return (
    <View style={styles.fill}>
      <VideoView
        player={player}
        style={[styles.fill, !hasFirstFrame && styles.hiddenUntilReady]}
        contentFit={contentFit}
        nativeControls={false}
        allowsPictureInPicture={false}
        startsPictureInPictureAutomatically={false}
        fullscreenOptions={{ enable: false }}
        surfaceType="textureView"
        useExoShutter={false}
        onFirstFrameRender={handleFirstFrame}
      />

      {!hasFirstFrame && !hasError && (
        <View style={styles.idleBadge} pointerEvents="none">
          <Ionicons name="play" size={10} color="#FFFFFF" />
        </View>
      )}

      {hasError && (
        <View style={styles.errorCenter} pointerEvents="none">
          <Ionicons name="videocam-off-outline" size={22} color="rgba(255,255,255,0.75)" />
        </View>
      )}

      {showControls && hasFirstFrame && !hasError && (
        <View style={styles.controlsRow}>
          <Pressable
            onPress={togglePlay}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={isPausedByUser ? 'Play video' : 'Pause video'}
            style={styles.controlBtn}
          >
            <Ionicons name={isPausedByUser ? 'play' : 'pause'} size={14} color="#FFFFFF" />
          </Pressable>
          {hasAudioTrack && (
            <Pressable
              onPress={toggleMute}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={isMuted ? 'Unmute video' : 'Mute video'}
              style={styles.controlBtn}
            >
              <Ionicons
                name={isMuted ? 'volume-mute' : 'volume-high'}
                size={14}
                color="#FFFFFF"
              />
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    height: '100%',
    position: 'relative',
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  hiddenUntilReady: {
    opacity: 0.01,
  },
  idleBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    width: 22,
    height: 22,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(15, 16, 26, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorCenter: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlsRow: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  controlBtn: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(15, 16, 26, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
