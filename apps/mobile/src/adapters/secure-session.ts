import type { SessionStore } from '@vgen/sdk';
import * as SecureStore from 'expo-secure-store';

const COOKIE_KEY = 'vgen_session_cookie_v1';
const TOKEN_KEY = 'vgen_session_token_v1';
const ACTIVE_KEY = 'vgen_session_active_v1';

/**
 * Android Keystore-backed SessionStore adapter injected into `@vgen/sdk`.
 *
 * Important Android OkHttp detail:
 * We intentionally return `null` from `getCookieHeader()` so OkHttp's shared
 * `CookieJar` (populated by `react-native-webview` with VGen's HttpOnly session
 * and refresh cookies) is NEVER shadowed by a manual `Cookie` header containing
 * only non-HttpOnly `document.cookie` values.
 */
export class SecureStoreSessionAdapter implements SessionStore {
  private tokenCache: string | null | undefined = undefined;
  private activeCache: boolean | undefined = undefined;

  async getCookieHeader(): Promise<string | null> {
    return null;
  }

  async getBearerToken(): Promise<string | null> {
    if (this.tokenCache !== undefined) return this.tokenCache;
    try {
      this.tokenCache = await SecureStore.getItemAsync(TOKEN_KEY);
      return this.tokenCache;
    } catch {
      return null;
    }
  }

  async setBearerToken(token: string | null): Promise<void> {
    this.tokenCache = token;
    if (token) {
      await SecureStore.setItemAsync(TOKEN_KEY, token);
    } else {
      await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
    }
  }

  async saveCredentials(creds: { cookie?: string | null; token?: string | null }): Promise<void> {
    // Clean up any legacy non-HttpOnly cookie value that could shadow OkHttp's CookieJar.
    await SecureStore.deleteItemAsync(COOKIE_KEY).catch(() => {});
    this.activeCache = true;
    await SecureStore.setItemAsync(ACTIVE_KEY, '1').catch(() => {});

    if (creds.token !== undefined) {
      await this.setBearerToken(creds.token);
    }
  }

  async hasAnyCredential(): Promise<boolean> {
    if (this.activeCache === true) return true;
    const [active, token] = await Promise.all([
      SecureStore.getItemAsync(ACTIVE_KEY).catch(() => null),
      this.getBearerToken(),
    ]);
    this.activeCache = active === '1' || Boolean(token);
    return this.activeCache;
  }

  async clear(): Promise<void> {
    this.tokenCache = null;
    this.activeCache = false;
    await Promise.allSettled([
      SecureStore.deleteItemAsync(COOKIE_KEY),
      SecureStore.deleteItemAsync(TOKEN_KEY),
      SecureStore.deleteItemAsync(ACTIVE_KEY),
    ]);
  }
}
