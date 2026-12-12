import type { AuthSessionUser } from '@vgen/sdk';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  WebView,
  type WebViewMessageEvent,
  type WebViewNavigation,
  type WebViewProps,
} from 'react-native-webview';

const NativeWebView = WebView as unknown as React.ComponentType<
  WebViewProps & { ref?: React.Ref<WebView> }
>;
import { useAuth } from '../../src/sdk/VGenClientProvider';
import { RADIUS, SPACING } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/ThemeProvider';

function isVGenWebOrigin(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && parsed.hostname === 'vgen.co';
  } catch {
    return false;
  }
}

const SESSION_PROBE_JS = `
(function() {
  if (window.location.origin !== 'https://vgen.co') return;
  if (window.__vgenAuthProbing) return;
  window.__vgenAuthProbing = true;
  fetch('https://api.vgen.co/user/session?withToken=true', { credentials: 'include' })
    .then(function(res) { return res.ok ? res.json() : null; })
    .then(function(data) {
      if (data && (data.user || data.userID)) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'VGEN_SESSION',
          data: data
        }));
      }
    })
    .catch(function() {})
    .finally(function() { window.__vgenAuthProbing = false; });
})();
true;
`;

/**
 * Legitimate interactive WebView login modal.
 * The user signs in directly on vgen.co (handling email/OAuth and any human verification).
 * Once signed in, the user's own session token is saved to Android Keystore via Expo SecureStore.
 */
export default function LoginModalScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const { saveSession } = useAuth();
  const webViewRef = useRef<WebView>(null);
  const currentUrlRef = useRef<string>('https://vgen.co/login');
  const canWebGoBackRef = useRef(false);
  const sawLoginPageRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState(
    'Sign in directly on vgen.co, then tap Sync if it does not redirect automatically.',
  );

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (canWebGoBackRef.current && webViewRef.current) {
          webViewRef.current.goBack();
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, []),
  );

  const probeSession = useCallback(() => {
    if (!isVGenWebOrigin(currentUrlRef.current)) return;
    webViewRef.current?.injectJavaScript(SESSION_PROBE_JS);
  }, []);

  const handleMessage = useCallback(
    async (event: WebViewMessageEvent) => {
      try {
        // Strictly ignore messages from any origin other than https://vgen.co
        if (!isVGenWebOrigin(event.nativeEvent.url)) return;

        const msg = JSON.parse(event.nativeEvent.data) as {
          type?: string;
          data?: Record<string, unknown>;
        };
        if (msg.type !== 'VGEN_SESSION' || !msg.data) return;

        const rawUser = (msg.data.user as Record<string, unknown> | undefined) ?? msg.data;
        const token =
          typeof msg.data.token === 'string'
            ? msg.data.token
            : typeof msg.data.accessToken === 'string'
              ? msg.data.accessToken
              : null;

        const userId =
          typeof rawUser.userID === 'string'
            ? rawUser.userID
            : typeof rawUser.id === 'string'
              ? rawUser.id
              : null;
        if (!userId) return;

        const handle =
          typeof rawUser.username === 'string' ? rawUser.username : userId;
        const displayName =
          typeof rawUser.displayName === 'string' ? rawUser.displayName : handle;

        const user: AuthSessionUser = {
          userId,
          handle,
          displayName,
          avatarUrl: typeof rawUser.avatarURL === 'string' ? rawUser.avatarURL : null,
          email: typeof rawUser.email === 'string' ? rawUser.email : null,
          badges: [],
          isVerified: false,
          isStarSeller: false,
          isStudio: false,
        };

        setStatusMessage(`Signed in as @${handle}! Saving session...`);
        await saveSession({
          token,
          cookie: null,
          user,
        });
        router.back();
      } catch {
        // Ignore non-JSON or unrelated messages from the web page
      }
    },
    [router, saveSession],
  );

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <Stack.Screen
        options={{
          title: 'Sign in to VGen',
          presentation: 'modal',
          headerRight: () => (
            <Pressable
              onPress={probeSession}
              style={[styles.syncBtn, { backgroundColor: palette.accent }]}
            >
              <Text style={[styles.syncBtnText, { color: palette.accentText }]}>Sync</Text>
            </Pressable>
          ),
        }}
      />

      <View
        style={[
          styles.banner,
          { backgroundColor: palette.surface, borderBottomColor: palette.border },
        ]}
      >
        <Ionicons name="shield-checkmark-outline" size={16} color={palette.accent} />
        <Text style={[styles.bannerText, { color: palette.textSecondary }]}>{statusMessage}</Text>
      </View>

      <View style={styles.webWrap}>
        <NativeWebView
          ref={webViewRef}
          source={{ uri: 'https://vgen.co/login' }}
          originWhitelist={['https://*']}
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          javaScriptEnabled
          domStorageEnabled
          allowFileAccess={false}
          allowFileAccessFromFileURLs={false}
          allowUniversalAccessFromFileURLs={false}
          mixedContentMode="never"
          userAgent="Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
          onShouldStartLoadWithRequest={(req) =>
            req.url === 'about:blank' || req.url.startsWith('https://')
          }
          onLoadStart={() => setLoading(true)}
          onLoadEnd={() => {
            setLoading(false);
          }}
          onNavigationStateChange={(navState: WebViewNavigation) => {
            currentUrlRef.current = navState.url;
            canWebGoBackRef.current = Boolean(navState.canGoBack);
            if (isVGenWebOrigin(navState.url) && navState.url.includes('/login')) {
              sawLoginPageRef.current = true;
              return;
            }
            if (sawLoginPageRef.current && isVGenWebOrigin(navState.url)) {
              probeSession();
            }
          }}
          onMessage={handleMessage}
        />

        {loading && (
          <View style={styles.loaderOverlay} pointerEvents="none">
            <ActivityIndicator size="large" color={palette.accent} />
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  syncBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  syncBtnText: { fontSize: 12, fontWeight: '800' },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  bannerText: { fontSize: 12, flex: 1, lineHeight: 17 },
  webWrap: { flex: 1, position: 'relative' },
  loaderOverlay: {
    position: 'absolute',
    top: 16,
    right: 16,
  },
});
