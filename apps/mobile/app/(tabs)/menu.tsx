import { COMMON_CURRENCIES, vgenUrls } from '@vgen/sdk';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArtistBadgeRow } from '../../src/components/StatusPill';
import { useAuth } from '../../src/sdk/VGenClientProvider';
import { usePreferences } from '../../src/store/preferences';
import { RADIUS, SPACING, type ThemeMode } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/ThemeProvider';
import { openInVGenBrowser } from '../../src/utils/openWeb';

const THEME_MODES: readonly { key: ThemeMode; label: string }[] = [
  { key: 'dark', label: 'Dark' },
  { key: 'light', label: 'Light' },
  { key: 'system', label: 'System' },
];

export default function MenuScreen() {
  const router = useRouter();
  const { palette, mode, setMode } = useTheme();
  const { currency, setCurrency, showMature, setShowMature } = usePreferences();
  const { user, isSignedIn, signOut } = useAuth();

  const quickLinks = [
    {
      title: 'VGen Challenge',
      subtitle: 'Monthly art contests & community voting',
      icon: 'trophy-outline' as const,
      url: vgenUrls.challenge(),
    },
    {
      title: 'VSONA Character Hub',
      subtitle: 'Browse character profiles on vsona.co',
      icon: 'sparkles-outline' as const,
      url: vgenUrls.vsona(),
    },
    {
      title: 'Help Center',
      subtitle: 'How VGen works, payments & safety',
      icon: 'help-circle-outline' as const,
      url: vgenUrls.help(),
    },
    {
      title: 'Terms of Service',
      subtitle: 'vgen.co/terms-of-service',
      icon: 'document-text-outline' as const,
      url: vgenUrls.terms(),
    },
    {
      title: 'Privacy Policy',
      subtitle: 'vgen.co/privacy-policy',
      icon: 'shield-checkmark-outline' as const,
      url: vgenUrls.privacy(),
    },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.heading, { color: palette.text }]}>Menu & Settings</Text>

        {/* Account Card (Phase 3 Interactive Login / Signed-In State) */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.cardTitle, { color: palette.text }]}>VGen Account</Text>
          {isSignedIn && user ? (
            <View style={styles.accountRow}>
              {user.avatarUrl ? (
                <Image source={{ uri: user.avatarUrl }} style={styles.avatar} contentFit="cover" />
              ) : (
                <View style={[styles.avatar, { backgroundColor: palette.surfaceElevated }]}>
                  <Ionicons name="person" size={22} color={palette.textMuted} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={[styles.accountName, { color: palette.text }]}>
                    {user.displayName}
                  </Text>
                  <ArtistBadgeRow artist={user} />
                </View>
                <Text style={[styles.cardSubtitle, { color: palette.textMuted }]}>
                  @{user.handle}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  void signOut();
                }}
                style={[styles.signOutBtn, { borderColor: palette.border }]}
              >
                <Text style={[styles.signOutText, { color: palette.danger }]}>Sign out</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <Text style={[styles.cardSubtitle, { color: palette.textMuted }]}>
                Sign in via the interactive VGen login screen to sync notifications, Direct
                Messages, cart items, and commission orders.
              </Text>
              <Pressable
                onPress={() => router.push('/auth/login' as Href)}
                style={[styles.signInBtn, { backgroundColor: palette.accent }]}
              >
                <Ionicons name="log-in-outline" size={18} color={palette.accentText} />
                <Text style={[styles.signInBtnText, { color: palette.accentText }]}>
                  Sign in to VGen
                </Text>
              </Pressable>
            </>
          )}
        </View>

        {/* Appearance */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.cardTitle, { color: palette.text }]}>Appearance</Text>
          <View style={styles.segmentRow}>
            {THEME_MODES.map((opt) => {
              const active = mode === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => setMode(opt.key)}
                  style={[
                    styles.segmentBtn,
                    {
                      backgroundColor: active ? palette.accent : palette.surfaceElevated,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      { color: active ? palette.accentText : palette.textSecondary },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Display Currency */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.cardTitle, { color: palette.text }]}>Display Currency</Text>
          <Text style={[styles.cardSubtitle, { color: palette.textMuted }]}>
            Converted live using VGen exchange rates
          </Text>
          <View style={styles.currencyGrid}>
            {COMMON_CURRENCIES.map((cur) => {
              const active = currency === cur.code;
              return (
                <Pressable
                  key={cur.code}
                  onPress={() => setCurrency(cur.code)}
                  style={[
                    styles.currencyChip,
                    {
                      backgroundColor: active ? palette.accent : palette.surfaceElevated,
                      borderColor: active ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.currencyText,
                      { color: active ? palette.accentText : palette.text },
                    ]}
                  >
                    {cur.symbol} {cur.code}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Content Safety */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                Show Mature Content (18+)
              </Text>
              <Text style={[styles.cardSubtitle, { color: palette.textMuted }]}>
                When off, mature artwork cards stay blurred until tapped
              </Text>
            </View>
            <Switch
              value={showMature}
              onValueChange={setShowMature}
              trackColor={{ false: palette.border, true: palette.accent }}
              thumbColor={showMature ? palette.accentText : '#F8FAFC'}
            />
          </View>
        </View>

        {/* VGen Web Links */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.cardTitle, { color: palette.text }]}>VGen Web & Community</Text>
          {quickLinks.map((link) => (
            <Pressable
              key={link.title}
              onPress={() => openInVGenBrowser(link.url)}
              style={[styles.linkRow, { borderTopColor: palette.border }]}
            >
              <Ionicons name={link.icon} size={22} color={palette.accent} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.linkTitle, { color: palette.text }]}>{link.title}</Text>
                <Text style={[styles.linkSub, { color: palette.textMuted }]}>{link.subtitle}</Text>
              </View>
              <Ionicons name="open-outline" size={16} color={palette.textMuted} />
            </Pressable>
          ))}
        </View>

        {/* Open Source & License (AGPL-3.0 Appropriate Legal Notices) */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.cardTitle, { color: palette.text }]}>Open Source & License</Text>
          <Text style={[styles.cardSubtitle, { color: palette.textMuted }]}>
            Copyright © 2026 gregvp00. Free and open-source software provided without warranty
            under GNU AGPL-3.0-or-later.
          </Text>
          <Pressable
            onPress={() => openInVGenBrowser('https://github.com/gregvp00/VGen-android')}
            style={[styles.linkRow, { borderTopColor: palette.border }]}
          >
            <Ionicons name="logo-github" size={22} color={palette.accent} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.linkTitle, { color: palette.text }]}>Source Code</Text>
              <Text style={[styles.linkSub, { color: palette.textMuted }]}>
                github.com/gregvp00/VGen-android
              </Text>
            </View>
            <Ionicons name="open-outline" size={16} color={palette.textMuted} />
          </Pressable>
          <Pressable
            onPress={() =>
              openInVGenBrowser('https://github.com/gregvp00/VGen-android/blob/main/LICENSE')
            }
            style={[styles.linkRow, { borderTopColor: palette.border }]}
          >
            <Ionicons name="scale-outline" size={22} color={palette.accent} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.linkTitle, { color: palette.text }]}>
                GNU AGPL-3.0-or-later
              </Text>
              <Text style={[styles.linkSub, { color: palette.textMuted }]}>
                View full FOSS license text
              </Text>
            </View>
            <Ionicons name="open-outline" size={16} color={palette.textMuted} />
          </Pressable>
        </View>

        <Text style={[styles.footerNote, { color: palette.textMuted }]}>
          VGen Android v0.1.0 · GNU AGPL-3.0-or-later · © 2026 gregvp00
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: SPACING.xxl },
  heading: { fontSize: 22, fontWeight: '900' },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  cardSubtitle: { fontSize: 12, lineHeight: 17 },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, marginTop: 4 },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountName: { fontSize: 15, fontWeight: '800' },
  signOutBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  signOutText: { fontSize: 12, fontWeight: '700' },
  signInBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: RADIUS.pill,
    marginTop: 4,
  },
  signInBtnText: { fontSize: 14, fontWeight: '800' },
  segmentRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  segmentText: { fontSize: 13, fontWeight: '700' },
  currencyGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  currencyChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  currencyText: { fontSize: 12, fontWeight: '700' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingTop: SPACING.md,
    marginTop: SPACING.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  linkTitle: { fontSize: 14, fontWeight: '700' },
  linkSub: { fontSize: 12, marginTop: 2 },
  footerNote: { fontSize: 11, textAlign: 'center', marginTop: SPACING.sm },
});
