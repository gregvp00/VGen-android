import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { RADIUS, SPACING } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

interface EmojiCategory {
  readonly key: string;
  readonly icon: string;
  readonly emojis: readonly string[];
}

const EMOJI_CATEGORIES: readonly EmojiCategory[] = [
  {
    key: 'popular',
    icon: '✨',
    emojis: [
      '✨', '💖', '🥹', '🥺', '🙏', '😭', '😊', '🥰',
      '😍', '🔥', '🎨', '🌸', '⭐', '💕', '🫶', '👍',
      '🎉', '👀', '💜', '💚', '🤍', '🤩', '😄', '😁',
      '🤗', '💫', '🦋', '🌙', '💐', '🎀', '🧸', '🍰',
    ],
  },
  {
    key: 'faces',
    icon: '😊',
    emojis: [
      '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣',
      '😊', '😇', '🙂', '😉', '😌', '😍', '🥰', '😘',
      '😋', '😛', '😜', '🤪', '🤨', '🧐', '🤓', '😎',
      '🤩', '🥳', '🥺', '🥹', '😢', '😭', '😤', '🤯',
      '😳', '🥵', '🥶', '😱', '🤔', '🤭', '🤫', '🫠',
    ],
  },
  {
    key: 'gestures',
    icon: '🫶',
    emojis: [
      '👋', '🤚', '✋', '👌', '🤌', '✌️', '🤞', '🫰',
      '🤟', '🤘', '🤙', '👍', '👎', '👏', '🙌', '🫶',
      '🤝', '🙏', '💪', '✍️', '🫡', '🫂', '💅', '👀',
    ],
  },
  {
    key: 'hearts',
    icon: '💖',
    emojis: [
      '❤️', '🩷', '🧡', '💛', '💚', '🩵', '💙', '💜',
      '🖤', '🩶', '🤍', '🤎', '💖', '💗', '💓', '💞',
      '💕', '💘', '💝', '❣️', '❤️‍🔥', '✨', '🌟', '💫',
    ],
  },
  {
    key: 'art',
    icon: '🎨',
    emojis: [
      '🎨', '🖌️', '🖍️', '✏️', '🖊️', '📐', '🖼️', '📷',
      '📸', '🎬', '🎵', '🎶', '🎮', '🕹️', '👾', '🐱',
      '🦊', '🐰', '🐻', '🐶', '🦋', '🌸', '🌺', '🌷',
      '🍀', '🌈', '☀️', '🌙', '⭐', '🎁', '🎊', '💎',
    ],
  },
];

interface EmojiPickerTrayProps {
  readonly onSelect: (emoji: string) => void;
  readonly onBackspace?: () => void;
  readonly onClose?: () => void;
}

export function EmojiPickerTray({ onSelect, onBackspace, onClose }: EmojiPickerTrayProps) {
  const { palette } = useTheme();
  const [activeKey, setActiveKey] = useState<string>(EMOJI_CATEGORIES[0]!.key);
  const current =
    EMOJI_CATEGORIES.find((c) => c.key === activeKey) ?? EMOJI_CATEGORIES[0]!;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: palette.surface, borderTopColor: palette.border },
      ]}
    >
      <View style={[styles.tabBar, { borderBottomColor: palette.border }]}>
        <View style={styles.tabGroup}>
          {EMOJI_CATEGORIES.map((cat) => {
            const active = cat.key === current.key;
            return (
              <Pressable
                key={cat.key}
                onPress={() => setActiveKey(cat.key)}
                style={[
                  styles.tabBtn,
                  active && { backgroundColor: palette.surfaceElevated },
                ]}
              >
                <Text style={styles.tabEmoji}>{cat.icon}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.tabActions}>
          {onBackspace && (
            <Pressable onPress={onBackspace} hitSlop={8} style={styles.actionIconBtn}>
              <Ionicons name="backspace-outline" size={20} color={palette.textSecondary} />
            </Pressable>
          )}
          {onClose && (
            <Pressable onPress={onClose} hitSlop={8} style={styles.actionIconBtn}>
              <Ionicons name="chevron-down" size={20} color={palette.textSecondary} />
            </Pressable>
          )}
        </View>
      </View>

      <ScrollView
        style={styles.gridScroll}
        contentContainerStyle={styles.grid}
        keyboardShouldPersistTaps="always"
        showsVerticalScrollIndicator={false}
      >
        {current.emojis.map((emoji, idx) => (
          <Pressable
            key={`${current.key}-${idx}`}
            onPress={() => onSelect(emoji)}
            style={({ pressed }) => [
              styles.emojiCell,
              pressed && { backgroundColor: palette.surfacePressed },
            ]}
          >
            <Text style={styles.emojiText}>{emoji}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 224,
    borderTopWidth: 1,
  },
  tabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  tabGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tabBtn: {
    width: 36,
    height: 32,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabEmoji: {
    fontSize: 18,
  },
  tabActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionIconBtn: {
    width: 34,
    height: 32,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridScroll: {
    flex: 1,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  emojiCell: {
    width: '12.5%',
    height: 44,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiText: {
    fontSize: 24,
  },
});
