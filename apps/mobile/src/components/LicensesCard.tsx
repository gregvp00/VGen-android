import type { LicenseOption, Money } from '@vgen/sdk';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RADIUS, SPACING } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

interface LicensesCardProps {
  readonly licenses: readonly LicenseOption[];
  readonly formatPrice: (money: Money | null | undefined) => string;
}

/**
 * Read-only (non-clickable) license availability checklist matching VGen web:
 * Personal, Commercial: Content, and Commercial: Merchandising (plus any custom
 * shop licenses), along with the percentage or fixed price increase for each.
 */
export function LicensesCard({ licenses, formatPrice }: LicensesCardProps) {
  const { palette } = useTheme();

  if (licenses.length === 0) return null;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: palette.surface, borderColor: palette.border },
      ]}
    >
      <View style={styles.headerRow}>
        <Ionicons name="shield-checkmark-outline" size={16} color={palette.accent} />
        <Text style={[styles.heading, { color: palette.text }]}>Available Licenses</Text>
      </View>

      <View style={styles.list}>
        {licenses.map((lic) => {
          let costLabel: string;
          let isSurcharge = false;
          if (!lic.isEnabled) {
            costLabel = 'Unavailable';
          } else if (!lic.isExtraCost) {
            costLabel = 'Included';
          } else if (lic.percentIncrease && lic.percentIncrease > 0) {
            costLabel = `+${lic.percentIncrease}%`;
            isSurcharge = true;
          } else if (lic.priceIncrease && lic.priceIncrease.amountMinor > 0) {
            costLabel = `+${formatPrice(lic.priceIncrease)}`;
            isSurcharge = true;
          } else {
            costLabel = 'Extra fee';
            isSurcharge = true;
          }

          return (
            <View
              key={lic.key}
              style={[
                styles.row,
                { borderTopColor: palette.border },
              ]}
            >
              <View
                style={[
                  styles.checkbox,
                  lic.isEnabled
                    ? { backgroundColor: palette.accent, borderColor: palette.accent }
                    : { backgroundColor: 'transparent', borderColor: palette.border },
                ]}
              >
                {lic.isEnabled ? (
                  <Ionicons name="checkmark" size={14} color={palette.accentText} />
                ) : (
                  <Ionicons name="close" size={12} color={palette.textMuted} />
                )}
              </View>

              <Text
                numberOfLines={1}
                style={[
                  styles.label,
                  { color: lic.isEnabled ? palette.text : palette.textMuted },
                ]}
              >
                {lic.label}
              </Text>

              <View
                style={[
                  styles.costPill,
                  {
                    backgroundColor: !lic.isEnabled
                      ? palette.surfaceElevated
                      : isSurcharge
                        ? palette.surfaceElevated
                        : palette.openBg,
                    borderColor: !lic.isEnabled
                      ? palette.border
                      : isSurcharge
                        ? palette.primary
                        : palette.openBg,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.costText,
                    {
                      color: !lic.isEnabled
                        ? palette.textMuted
                        : isSurcharge
                          ? palette.primary
                          : palette.openText,
                    },
                  ]}
                >
                  {costLabel}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    gap: SPACING.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  heading: {
    fontSize: 14,
    fontWeight: '800',
  },
  list: {
    gap: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  costPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  costText: {
    fontSize: 11,
    fontWeight: '800',
  },
});
