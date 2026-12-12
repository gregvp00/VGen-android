import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React, { useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useConversations } from '../../src/hooks/useVGenQueries';
import { useAuth } from '../../src/sdk/VGenClientProvider';
import { useTheme } from '../../src/theme/ThemeProvider';

export default function TabsLayout() {
  const { palette } = useTheme();
  const { isSignedIn } = useAuth();
  const convsQuery = useConversations();
  const unreadMessages = useMemo(
    () =>
      isSignedIn
        ? (convsQuery.data ?? []).reduce((sum, c) => sum + (c.unreadCount || 0), 0)
        : 0,
    [isSignedIn, convsQuery.data],
  );
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 10);

  return (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: palette.accent,
        tabBarInactiveTintColor: palette.textMuted,
        tabBarStyle: {
          backgroundColor: palette.tabBarBg,
          borderTopColor: palette.border,
          height: 54 + bottomInset,
          paddingBottom: bottomInset,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 9.5,
          fontWeight: '600',
        },
        tabBarItemStyle: {
          paddingHorizontal: 0,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Explore',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="compass-outline" size={size - 1} color={typeof color === 'string' ? color : palette.textMuted} />
          ),
        }}
      />
      <Tabs.Screen
        name="commissions"
        options={{
          title: 'Services',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="brush-outline" size={size - 1} color={typeof color === 'string' ? color : palette.textMuted} />
          ),
        }}
      />
      <Tabs.Screen
        name="shop"
        options={{
          title: 'Shop',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="bag-handle-outline" size={size - 1} color={typeof color === 'string' ? color : palette.textMuted} />
          ),
        }}
      />
      <Tabs.Screen
        name="artists"
        options={{
          title: 'Artists+',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="people-outline" size={size - 1} color={typeof color === 'string' ? color : palette.textMuted} />
          ),
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: 'Messages',
          tabBarBadge: unreadMessages > 0 ? (unreadMessages > 99 ? '99+' : unreadMessages) : undefined,
          tabBarBadgeStyle: {
            backgroundColor: palette.accent,
            color: palette.accentText,
            fontSize: 10,
            fontWeight: '800',
          },
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="chatbubble-ellipses-outline" size={size - 1} color={typeof color === 'string' ? color : palette.textMuted} />
          ),
        }}
      />
      <Tabs.Screen
        name="saved"
        options={{
          title: 'Saved',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="bookmark-outline" size={size - 1} color={typeof color === 'string' ? color : palette.textMuted} />
          ),
        }}
      />
      <Tabs.Screen
        name="menu"
        options={{
          title: 'Menu',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="menu-outline" size={size - 1} color={typeof color === 'string' ? color : palette.textMuted} />
          ),
        }}
      />
    </Tabs>
  );
}
