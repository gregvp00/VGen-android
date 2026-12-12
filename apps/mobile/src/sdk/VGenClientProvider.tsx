import {
  createVGenClient,
  formatMoney,
  type AuthSessionUser,
  type Money,
  type VGenClient,
} from '@vgen/sdk';
import { useQueryClient } from '@tanstack/react-query';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ReactNativeHttpTransport } from '../adapters/rn-transport';
import { SecureStoreSessionAdapter } from '../adapters/secure-session';
import { usePreferences } from '../store/preferences';

interface VGenRuntimeContextValue {
  readonly client: VGenClient;
  readonly user: AuthSessionUser | null;
  readonly isSignedIn: boolean;
  readonly isCheckingSession: boolean;
  saveSession: (creds: {
    token?: string | null;
    cookie?: string | null;
    user?: AuthSessionUser | null;
  }) => Promise<void>;
  refreshSession: () => Promise<AuthSessionUser | null>;
  signOut: () => Promise<void>;
}

const VGenClientContext = createContext<VGenRuntimeContextValue | null>(null);

export function VGenClientProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const sessionStore = useMemo(() => new SecureStoreSessionAdapter(), []);
  const client = useMemo(
    () =>
      createVGenClient({
        transport: new ReactNativeHttpTransport(14_000),
        sessionStore,
        maxConcurrent: 4,
        maxRetries: 2,
      }),
    [sessionStore],
  );

  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);

  const refreshSession = useCallback(async (): Promise<AuthSessionUser | null> => {
    setIsCheckingSession(true);
    try {
      // Never auto-login from stray WebView/OkHttp cookies unless the user explicitly signed in.
      const hasCred = await sessionStore.hasAnyCredential();
      if (!hasCred) {
        setUser(null);
        return null;
      }

      const verified = await client.account.getSession();
      if (!verified) {
        await sessionStore.clear();
        setUser(null);
        return null;
      }
      setUser(verified);
      return verified;
    } catch {
      setUser(null);
      return null;
    } finally {
      setIsCheckingSession(false);
    }
  }, [client, sessionStore]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const saveSession = useCallback(
    async (creds: {
      token?: string | null;
      cookie?: string | null;
      user?: AuthSessionUser | null;
    }) => {
      client.account.clearMessagingCache();
      await sessionStore.saveCredentials({ token: creds.token, cookie: creds.cookie });
      if (creds.user) {
        setUser(creds.user);
      } else {
        await refreshSession();
      }
      await queryClient.invalidateQueries({ queryKey: ['vgen', 'account'] });
    },
    [queryClient, refreshSession, sessionStore],
  );

  const signOut = useCallback(async () => {
    await fetch('https://api.vgen.co/user/logout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'x-client-id': 'vgen-web' },
    }).catch(() => {});
    client.account.clearMessagingCache();
    await sessionStore.clear();
    setUser(null);
    await queryClient.invalidateQueries({ queryKey: ['vgen', 'account'] });
  }, [client, queryClient, sessionStore]);

  const value = useMemo<VGenRuntimeContextValue>(
    () => ({
      client,
      user,
      isSignedIn: Boolean(user),
      isCheckingSession,
      saveSession,
      refreshSession,
      signOut,
    }),
    [client, user, isCheckingSession, saveSession, refreshSession, signOut],
  );

  return <VGenClientContext.Provider value={value}>{children}</VGenClientContext.Provider>;
}

export function useVGenClient(): VGenClient {
  const ctx = useContext(VGenClientContext);
  if (!ctx) {
    throw new Error('useVGenClient must be used inside VGenClientProvider');
  }
  return ctx.client;
}

export function useAuth() {
  const ctx = useContext(VGenClientContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside VGenClientProvider');
  }
  return {
    user: ctx.user,
    isSignedIn: ctx.isSignedIn,
    isCheckingSession: ctx.isCheckingSession,
    saveSession: ctx.saveSession,
    refreshSession: ctx.refreshSession,
    signOut: ctx.signOut,
  };
}

export function useMoneyFormatter(rates: Record<string, number> | undefined) {
  const client = useVGenClient();
  const { currency } = usePreferences();

  return useCallback(
    (money: Money | null | undefined): string => {
      if (!money) return 'Contact for price';
      if (rates && Object.keys(rates).length > 0) {
        const converted = client.rates.convertMoney(money, currency, rates);
        return formatMoney(converted);
      }
      return formatMoney(money);
    },
    [client, currency, rates],
  );
}
