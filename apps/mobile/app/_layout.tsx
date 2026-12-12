import { PixelifySans_700Bold, useFonts } from '@expo-google-fonts/pixelify-sans';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack, usePathname, useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SavedListPickerProvider } from '../src/components/SavedListPickerProvider';
import { VGenClientProvider } from '../src/sdk/VGenClientProvider';
import { PreferencesProvider } from '../src/store/preferences';
import { ThemeProvider, useTheme } from '../src/theme/ThemeProvider';

function RootStack() {
  const { palette } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  // Fallback Android hardware/gesture back handler:
  // Any screen other than the Home (Explore) tab returns back instead of closing the app.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (router.canGoBack()) {
        router.back();
        return true;
      }
      const current = pathnameRef.current;
      if (current && current !== '/' && current !== '/index') {
        router.navigate('/' as Href);
        return true;
      }
      // On Home screen with no back stack: allow Android to close/minimize the app.
      return false;
    });
    return () => sub.remove();
  }, [router]);

  return (
    <>
      <StatusBar style={palette.isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: palette.bg },
          headerTintColor: palette.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: palette.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="search" options={{ title: 'Search VGen' }} />
        <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
        <Stack.Screen name="messages/[channelType]/[channelId]" options={{ title: 'Messages' }} />
        <Stack.Screen name="artist/[handle]" options={{ title: 'Artist' }} />
        <Stack.Screen name="service/[handle]/[slug]/[id]" options={{ title: 'Commission Service' }} />
        <Stack.Screen name="product/[handle]/[slug]/[id]" options={{ title: 'Shop Product' }} />
        <Stack.Screen
          name="showcase/[handle]/[slug]/[id]"
          options={{ title: 'Artwork', headerTransparent: false }}
        />
        <Stack.Screen
          name="auth/login"
          options={{ title: 'Sign in to VGen', presentation: 'modal' }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  useFonts({ PixelifySans_700Bold });

  const queryClient = useMemo(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            gcTime: 30 * 60 * 1000,
            refetchOnWindowFocus: false,
          },
        },
      }),
    [],
  );

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <PreferencesProvider>
          <ThemeProvider>
            <QueryClientProvider client={queryClient}>
              <VGenClientProvider>
                <SavedListPickerProvider>
                  <RootStack />
                </SavedListPickerProvider>
              </VGenClientProvider>
            </QueryClientProvider>
          </ThemeProvider>
        </PreferencesProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
