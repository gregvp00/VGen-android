import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { RADIUS, SPACING } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

interface CollapsibleSectionProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly defaultExpanded?: boolean;
  /** When set alongside `text`, previews up to this many lines while collapsed (e.g. 10). */
  readonly previewText?: string;
  readonly collapsedLines?: number;
  readonly children?: React.ReactNode;
}

export function CollapsibleSection({
  title,
  subtitle,
  defaultExpanded = false,
  previewText,
  collapsedLines = 10,
  children,
}: CollapsibleSectionProps) {
  const { palette } = useTheme();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [isTruncated, setIsTruncated] = useState(false);

  const hasPreviewMode = typeof previewText === 'string';
  const showFooterToggle =
    hasPreviewMode && (expanded || isTruncated || previewText.split('\n').length > collapsedLines || previewText.length > 320);

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: palette.surface, borderColor: palette.border },
      ]}
    >
      {hasPreviewMode ? (
        <View style={styles.header}>
          <Text style={[styles.title, { color: palette.text }]}>{title}</Text>
        </View>
      ) : (
        <Pressable
          onPress={() => setExpanded((prev) => !prev)}
          style={styles.header}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: palette.text }]}>{title}</Text>
            {subtitle && !expanded && (
              <Text style={[styles.subtitle, { color: palette.textMuted }]}>{subtitle}</Text>
            )}
          </View>
          <Ionicons
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={palette.textSecondary}
          />
        </Pressable>
      )}

      {hasPreviewMode ? (
        <View style={[styles.body, { borderTopColor: palette.border }]}>
          <Text
            numberOfLines={expanded ? undefined : collapsedLines}
            onTextLayout={(e) => {
              if (!expanded && e.nativeEvent.lines.length >= collapsedLines) {
                setIsTruncated(true);
              }
            }}
            style={[styles.previewText, { color: palette.textSecondary }]}
          >
            {previewText}
          </Text>
          {showFooterToggle && (
            <Pressable
              onPress={() => setExpanded((prev) => !prev)}
              style={[styles.toggleBtn, { borderTopColor: palette.border }]}
            >
              <Text style={[styles.toggleText, { color: palette.accent }]}>
                {expanded ? 'Show less' : `Read full ${title}`}
              </Text>
              <Ionicons
                name={expanded ? 'chevron-up' : 'chevron-down'}
                size={15}
                color={palette.accent}
              />
            </Pressable>
          )}
        </View>
      ) : (
        expanded && (
          <View style={[styles.body, { borderTopColor: palette.border }]}>{children}</View>
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: 13,
    gap: SPACING.sm,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  body: {
    padding: SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  previewText: {
    fontSize: 13,
    lineHeight: 20,
  },
  toggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  toggleText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
