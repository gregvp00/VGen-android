import {
  isVGenError,
  type ArtistDirectoryParams,
  type CommissionFilterParams,
  type ConversationListMode,
  type NotificationCategory,
  type ShopFilterParams,
  type ShowcaseFeedParams,
  type VGenListItemKind,
} from '@vgen/sdk';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useAuth, useVGenClient } from '../sdk/VGenClientProvider';

export function shouldRetryVGenRequest(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false;
  if (isVGenError(error)) {
    if (
      error.code === 'BOT_CHALLENGE' ||
      error.code === 'NOT_FOUND' ||
      error.code === 'PARSE_DRIFT' ||
      error.code === 'AUTH_REQUIRED'
    ) {
      return false;
    }
  }
  return true;
}

export function useExchangeRates() {
  const client = useVGenClient();
  return useQuery({
    queryKey: ['vgen', 'exchange-rates'],
    queryFn: ({ signal }) => client.rates.getExchangeRates(signal),
    staleTime: 60 * 60 * 1000,
    retry: shouldRetryVGenRequest,
  });
}

export function useHomeSnapshot() {
  const client = useVGenClient();
  return useQuery({
    queryKey: ['vgen', 'home-snapshot'],
    queryFn: ({ signal }) => client.discovery.getHomeSnapshot(signal),
    staleTime: 5 * 60 * 1000,
    retry: shouldRetryVGenRequest,
  });
}

export function useShowcaseFeed(params: Omit<ShowcaseFeedParams, 'cursor' | 'signal'>) {
  const client = useVGenClient();
  return useInfiniteQuery({
    queryKey: ['vgen', 'showcase-feed', params],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      client.discovery.getShowcaseFeed({
        ...params,
        cursor: pageParam,
        signal,
      }),
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.nextCursor : undefined),
    staleTime: 5 * 60 * 1000,
    retry: shouldRetryVGenRequest,
  });
}

export function useCommissionsList(params: Omit<CommissionFilterParams, 'cursor' | 'signal'>) {
  const client = useVGenClient();
  return useInfiniteQuery({
    queryKey: ['vgen', 'commissions', params],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      client.commissions.list({
        ...params,
        cursor: pageParam,
        signal,
      }),
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.nextCursor : undefined),
    staleTime: 5 * 60 * 1000,
    retry: shouldRetryVGenRequest,
  });
}

export function useShopList(params: Omit<ShopFilterParams, 'cursor' | 'signal'>) {
  const client = useVGenClient();
  return useInfiniteQuery({
    queryKey: ['vgen', 'shop', params],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      client.shop.list({
        ...params,
        cursor: pageParam,
        signal,
      }),
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.nextCursor : undefined),
    staleTime: 5 * 60 * 1000,
    retry: shouldRetryVGenRequest,
  });
}

export function useArtistDirectory(params: Omit<ArtistDirectoryParams, 'cursor' | 'signal'>) {
  const client = useVGenClient();
  return useInfiniteQuery({
    queryKey: ['vgen', 'artists-directory', params],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      client.artists.listDirectory({
        ...params,
        cursor: pageParam,
        signal,
      }),
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.nextCursor : undefined),
    staleTime: 5 * 60 * 1000,
    retry: shouldRetryVGenRequest,
  });
}

export function useArtistProfile(handle: string) {
  const client = useVGenClient();
  return useQuery({
    queryKey: ['vgen', 'artist', handle],
    queryFn: ({ signal }) => client.artists.getProfile(handle, signal),
    enabled: Boolean(handle),
    staleTime: 10 * 60 * 1000,
    retry: shouldRetryVGenRequest,
  });
}

export function useServiceDetail(handle: string, slug: string, id: string) {
  const client = useVGenClient();
  return useQuery({
    queryKey: ['vgen', 'service', handle, slug, id],
    queryFn: ({ signal }) => client.commissions.getService(handle, slug, id, signal),
    enabled: Boolean(handle && id),
    staleTime: 10 * 60 * 1000,
    retry: shouldRetryVGenRequest,
  });
}

export function useProductDetail(handle: string, slug: string, id: string) {
  const client = useVGenClient();
  return useQuery({
    queryKey: ['vgen', 'product', handle, slug, id],
    queryFn: ({ signal }) => client.shop.getProduct(handle, slug, id, signal),
    enabled: Boolean(handle && id),
    staleTime: 10 * 60 * 1000,
    retry: shouldRetryVGenRequest,
  });
}

export function useShowcaseDetail(handle: string, slug: string, id: string) {
  const client = useVGenClient();
  return useQuery({
    queryKey: ['vgen', 'showcase', handle, slug, id],
    queryFn: ({ signal }) => client.showcases.getDetail(handle, slug, id, signal),
    enabled: Boolean(handle && id),
    staleTime: 10 * 60 * 1000,
    retry: shouldRetryVGenRequest,
  });
}

export function useSearchAutocomplete(query: string) {
  const client = useVGenClient();
  return useQuery({
    queryKey: ['vgen', 'autocomplete', query],
    queryFn: ({ signal }) => client.search.autocomplete(query, signal),
    enabled: query.trim().length >= 2,
    staleTime: 2 * 60 * 1000,
    retry: false,
  });
}

export function useSearchResults(submittedQuery: string) {
  const client = useVGenClient();
  return useQuery({
    queryKey: ['vgen', 'search', submittedQuery],
    queryFn: ({ signal }) => client.search.query({ query: submittedQuery, signal }),
    enabled: submittedQuery.trim().length >= 1,
    staleTime: 3 * 60 * 1000,
    retry: shouldRetryVGenRequest,
  });
}

export function useMyCarts() {
  const client = useVGenClient();
  const { isSignedIn } = useAuth();
  return useQuery({
    queryKey: ['vgen', 'account', 'carts'],
    queryFn: ({ signal }) => client.account.getMyCarts(signal),
    enabled: isSignedIn,
    staleTime: 2 * 60 * 1000,
    retry: false,
  });
}

export function useSavedLists() {
  const client = useVGenClient();
  const { user, isSignedIn } = useAuth();
  return useQuery({
    queryKey: ['vgen', 'account', 'saved-lists', user?.userId],
    queryFn: ({ signal }) => client.account.getSavedLists(user!.userId, signal),
    enabled: isSignedIn && Boolean(user?.userId),
    staleTime: 30 * 1000,
    refetchOnMount: 'always',
    refetchOnReconnect: true,
    retry: shouldRetryVGenRequest,
  });
}

export function useSavedListItems(listId: string | null) {
  const client = useVGenClient();
  const { isSignedIn } = useAuth();
  return useQuery({
    queryKey: ['vgen', 'account', 'saved-list-items', listId],
    queryFn: ({ signal }) => client.account.getSavedListItems(listId!, { limit: 60, signal }),
    enabled: isSignedIn && Boolean(listId),
    staleTime: 30 * 1000,
    refetchOnMount: 'always',
    retry: shouldRetryVGenRequest,
  });
}

export function useItemSavedListIds(kind: VGenListItemKind | null, itemId: string | null) {
  const client = useVGenClient();
  const { isSignedIn } = useAuth();
  return useQuery({
    queryKey: ['vgen', 'account', 'item-list-ids', kind, itemId],
    queryFn: ({ signal }) =>
      client.account.getListIdsForItem({ kind: kind!, itemId: itemId!, signal }),
    enabled: isSignedIn && Boolean(kind && itemId),
    staleTime: 10 * 1000,
    refetchOnMount: 'always',
    retry: false,
  });
}

export function useNotifications(category: NotificationCategory = 'ALL') {
  const client = useVGenClient();
  const { isSignedIn } = useAuth();
  return useQuery({
    queryKey: ['vgen', 'account', 'notifications', category],
    queryFn: ({ signal }) => client.account.getNotifications({ category, signal }),
    enabled: isSignedIn,
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
    refetchOnMount: 'always',
    refetchOnReconnect: true,
    retry: shouldRetryVGenRequest,
  });
}

export function useConversations(mode: ConversationListMode = 'active') {
  const client = useVGenClient();
  const { isSignedIn } = useAuth();
  return useQuery({
    queryKey: ['vgen', 'account', 'conversations', mode],
    queryFn: ({ signal }) => client.account.getConversations({ mode, signal }),
    enabled: isSignedIn,
    staleTime: 20 * 1000,
    refetchInterval: 30 * 1000,
    refetchOnMount: 'always',
    refetchOnReconnect: true,
    retry: shouldRetryVGenRequest,
  });
}

export function useUserBlockStatus(targetUserId: string | null) {
  const client = useVGenClient();
  const { isSignedIn } = useAuth();
  return useQuery({
    queryKey: ['vgen', 'account', 'block-status', targetUserId],
    queryFn: ({ signal }) => client.account.getUserBlockStatus(targetUserId!, signal),
    enabled: isSignedIn && Boolean(targetUserId),
    staleTime: 30 * 1000,
    retry: false,
  });
}

export function useConversationThread(channelType: string, channelId: string) {
  const client = useVGenClient();
  const { isSignedIn } = useAuth();
  return useQuery({
    queryKey: ['vgen', 'account', 'thread', channelType, channelId],
    queryFn: ({ signal }) =>
      client.account.getConversationThread({ channelType, channelId, limit: 40, signal }),
    enabled: isSignedIn && Boolean(channelType && channelId),
    staleTime: 5 * 1000,
    refetchInterval: 12 * 1000,
    refetchOnMount: 'always',
    refetchOnReconnect: true,
    retry: shouldRetryVGenRequest,
  });
}

export function useActiveOrders() {
  const client = useVGenClient();
  const { isSignedIn } = useAuth();
  return useQuery({
    queryKey: ['vgen', 'account', 'orders'],
    queryFn: ({ signal }) => client.account.getActiveOrders(signal),
    enabled: isSignedIn,
    staleTime: 2 * 60 * 1000,
    retry: false,
  });
}
