/**
 * 아바타 React Query Hooks
 *
 * 원칙:
 * - SRP: 각 Hook은 하나의 API 호출만 담당
 * - 선언적 API: Hook 이름만으로 기능 파악 가능
 * - 캐싱 전략: Query Key 체계적 관리
 *
 * 네이밍 규칙:
 * - useXxx: 조회 (Query)
 * - useXxxMutation: 변경 (Mutation)
 */

import { paidCurrencyKey } from '~/features/wallet/queries/paidCurrencyQueries';
import {
  hashKey,
  infiniteQueryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useEffect, useId, useRef } from 'react';
import { isAxiosError } from 'axios';
import { useAppLanguage } from '~/i18n';
import { queryKeys } from '~/services/queryClient';
import type { AppLanguage } from '~/i18n/language';
import { useUserStore } from '~/stores/user/userStore';

import { QUERY_KEY_PREFIX, QUERY_OPTIONS } from '../models/avatarConstants';
import type {
  Avatar,
  AvatarItemListFilters,
  AvatarItemListMode,
  AvatarItemPage,
  UpdateEquippedItemsRequest,
} from '../models/Avatar';
import type { PurchaseItemsRequest } from '../models/Item';
import { AvatarVersionBlockedError } from '../api/avatarVersion';
import { avatarService } from '../api/avatarApi';
import { pointService } from '~/features/point/api/pointApi';
import {
  getSessionSnapshot,
  isSessionCurrent,
  useAuthStore,
  type SessionSnapshot,
} from '~/features/auth/stores/authStore';
import { SessionSupersededError } from '~/utils/storage/errors';

type PurchaseOperation = PurchaseItemsRequest & { sessionSnapshot?: SessionSnapshot };
type EquipOperation = UpdateEquippedItemsRequest & { sessionSnapshot?: SessionSnapshot };
type PurchaseAndEquipOperation = {
  itemIds: readonly number[];
  avatarId: number;
  sessionSnapshot?: SessionSnapshot;
};

// ===================================
// Query Keys (캐시 키 관리)
// ===================================

/**
 * Query Key 팩토리
 *
 * 장점:
 * - 타입 안정성
 * - 중복 방지
 * - 계층적 무효화 가능
 */
export const avatarQueryKeys = {
  all: [QUERY_KEY_PREFIX.AVATAR] as const,

  // 아이템 관련
  items: () => [...avatarQueryKeys.all, QUERY_KEY_PREFIX.ITEMS] as const,
  sessionItems: (session: SessionSnapshot) => [...avatarQueryKeys.items(), session] as const,
  itemList: (
    mode: AvatarItemListMode,
    session: SessionSnapshot,
    language: AppLanguage,
    filters: AvatarItemListFilters,
  ) => [...avatarQueryKeys.sessionItems(session), mode, language, filters] as const,
  catalogProgress: (session: SessionSnapshot) =>
    [...avatarQueryKeys.all, 'catalogProgress', session] as const,

  // 아바타 관련
  avatars: () => [...avatarQueryKeys.all, 'avatars'] as const,
  mainAvatar: () => [...avatarQueryKeys.avatars(), QUERY_KEY_PREFIX.MAIN_AVATAR] as const,
};

// ===================================
// Queries (조회)
// ===================================

function useAvatarQuerySession(): SessionSnapshot {
  const generation = useAuthStore((state) => state.sessionGeneration);
  const userId = useUserStore((state) => state.currentUser?.id ?? null);
  return { generation, userId };
}

function itemListOptions(
  mode: AvatarItemListMode,
  session: SessionSnapshot,
  language: AppLanguage,
  filters: AvatarItemListFilters,
) {
  const getPage = mode === 'dressing' ? avatarService.getItems : avatarService.getCatalogItems;
  return infiniteQueryOptions({
    queryKey: avatarQueryKeys.itemList(mode, session, language, filters),
    queryFn: ({ pageParam, signal }) =>
      getPage({ ...filters, language, cursor: pageParam }, session, signal),
    initialPageParam: null as number | null,
    getNextPageParam: (lastPage, _pages, _cursor, cursors) =>
      lastPage.hasNext && lastPage.cursor != null && !cursors.includes(lastPage.cursor)
        ? lastPage.cursor
        : undefined,
    staleTime: QUERY_OPTIONS.STALE_TIME,
    gcTime: QUERY_OPTIONS.GC_TIME,
    retry: (failures, error) =>
      !(isAxiosError(error) && error.response?.status === 400) &&
      failures < QUERY_OPTIONS.RETRY_COUNT,
  });
}

function firstItemPage(data: InfiniteData<AvatarItemPage>): InfiniteData<AvatarItemPage> {
  return { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) };
}

export function useAvatarItems(
  mode: AvatarItemListMode,
  filters: AvatarItemListFilters,
  enabled = true,
) {
  const session = useAvatarQuerySession();
  const language = useAppLanguage();
  const client = useQueryClient();
  const options = itemListOptions(mode, session, language, filters);
  const query = useInfiniteQuery({ ...options, enabled: enabled && session.userId != null });
  const queryHash = hashKey(options.queryKey);

  useEffect(
    () => () => {
      // React Query가 이전 구독을 해제한 뒤에도 다른 화면에서 쓰는 캐시는 유지한다.
      void Promise.resolve().then(() => {
        const previous = client.getQueryCache().get<InfiniteData<AvatarItemPage>>(queryHash);
        if (!previous || previous.getObserversCount() > 0) return;
        const key = { queryKey: previous.queryKey, exact: true } as const;
        void client.cancelQueries(key);
        const { data, dataUpdatedAt } = previous.state;
        if (data && data.pages.length > 1) {
          client.setQueryData(key.queryKey, firstItemPage(data), { updatedAt: dataUpdatedAt });
        }
        void client.invalidateQueries({ ...key, refetchType: 'none' });
      });
    },
    [client, queryHash],
  );

  const retryItems = () => {
    if (query.isFetchNextPageError) {
      if (isAxiosError(query.error) && query.error.response?.status === 400) {
        return client.resetQueries({ queryKey: options.queryKey, exact: true });
      }
      return query.fetchNextPage({ cancelRefetch: false });
    }
    return query.refetch();
  };
  return { ...query, retryItems };
}

export function useAvatarCatalogProgress(enabled = true) {
  const session = useAvatarQuerySession();
  return useQuery({
    queryKey: avatarQueryKeys.catalogProgress(session),
    queryFn: ({ signal }) => avatarService.getCatalogProgress(session, signal),
    enabled: enabled && session.userId != null,
    refetchOnMount: 'always',
    staleTime: QUERY_OPTIONS.STALE_TIME,
    gcTime: QUERY_OPTIONS.GC_TIME,
  });
}

/**
 * 메인 아바타 조회
 *
 * @returns Query Result
 *
 * 사용 예시:
 * ```tsx
 * const { data: avatar, isLoading } = useMainAvatar();
 * ```
 */
export function useMainAvatar(): UseQueryResult<Avatar, Error> {
  return useQuery({
    queryKey: avatarQueryKeys.mainAvatar(),
    queryFn: () => avatarService.getMainAvatar(),
    staleTime: QUERY_OPTIONS.STALE_TIME,
    gcTime: QUERY_OPTIONS.GC_TIME,
  });
}

// ===================================
// Mutations (변경)
// ===================================

async function purchaseOrVerifyOwnership(
  request: PurchaseItemsRequest,
  session: SessionSnapshot | undefined,
  language: AppLanguage,
): Promise<void> {
  try {
    await avatarService.purchaseItems(request, session);
  } catch (error) {
    if (error instanceof AvatarVersionBlockedError) throw error;
    if (!session || !isSessionCurrent(session)) throw error;
    if (isAxiosError(error) && error.response && error.response.status < 500) throw error;

    // 응답 유실 시 POST를 반복하지 않고, 필터와 무관하게 모든 구매 대상의 보유를 확인한다.
    const missing = new Set(request.itemIds);
    if (!missing.size) throw error;
    // 배경은 도감에서, 함께 구매한 의상은 착용 목록에서 확인한다.
    const sources =
      request.itemTypeId && missing.size > 1
        ? [request.itemTypeId, undefined]
        : [request.itemTypeId];
    for (const itemTypeId of sources) {
      const visited = new Set<number>();
      let cursor: number | null = null;
      while (missing.size) {
        const page: AvatarItemPage = itemTypeId
          ? await avatarService.getCatalogItems(
              { itemTypeId, ownership: 'OWNED', language, cursor },
              session,
            )
          : await avatarService.getItems({ ownership: 'OWNED', language, cursor }, session);
        if (!isSessionCurrent(session)) throw new SessionSupersededError();
        for (const item of page.content) {
          if (item.isOwned) missing.delete(item.id);
        }
        if (!page.hasNext || page.cursor == null || visited.has(page.cursor)) break;
        cursor = page.cursor;
        visited.add(cursor);
      }
    }
    if (missing.size) throw error;
  }
}

async function reconcilePurchase(
  queryClient: ReturnType<typeof useQueryClient>,
  request: PurchaseOperation,
): Promise<void> {
  const { sessionSnapshot } = request;
  if (!sessionSnapshot || !isSessionCurrent(sessionSnapshot)) return;
  const sessionLists = { queryKey: avatarQueryKeys.sessionItems(sessionSnapshot) };
  await queryClient.cancelQueries(sessionLists);
  if (!isSessionCurrent(sessionSnapshot)) return;
  // 재진입하거나 목록 갱신이 실패해도 구매한 아이템을 다시 판매하지 않는다.
  for (const [key, data] of queryClient.getQueriesData<InfiniteData<AvatarItemPage>>(
    sessionLists,
  )) {
    if (!data) continue;
    const [, , , , , filters] = key as ReturnType<typeof avatarQueryKeys.itemList>;
    const head = firstItemPage(data);
    queryClient.setQueryData<InfiniteData<AvatarItemPage>>(key, {
      ...head,
      pages: head.pages.map((page) => ({
        ...page,
        content: page.content.flatMap((item) => {
          if (!request.itemIds.includes(item.id)) return [item];
          return filters.ownership === 'UNOWNED' ? [] : [{ ...item, isOwned: true }];
        }),
      })),
    });
  }
  void queryClient.invalidateQueries(sessionLists);
  if (request.items?.some((item) => item.paymentMethod === 'PAID_CURRENCY')) {
    void queryClient.invalidateQueries({ queryKey: paidCurrencyKey(sessionSnapshot) });
  }
  void queryClient.invalidateQueries({
    queryKey: avatarQueryKeys.catalogProgress(sessionSnapshot),
  });
  if (request.items && !request.items.some((item) => item.paymentMethod === 'POINT')) return;
  void queryClient.invalidateQueries({ queryKey: queryKeys.point.all });
  // 포인트 동기화 (재시도 로직: 실패 시 최대 3회 재시도)
  const MAX_RETRIES = 3;
  const RETRY_DELAY_MS = 1000;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    if (!isSessionCurrent(sessionSnapshot)) return;
    try {
      await pointService.refreshUserPoint(sessionSnapshot);
      if (!isSessionCurrent(sessionSnapshot)) return;
      console.log('💰 [usePurchaseItems] 포인트 동기화 성공');
      break; // 성공 시 루프 종료
    } catch (error) {
      if (!isSessionCurrent(sessionSnapshot)) return;
      console.warn(`⚠️ [usePurchaseItems] 포인트 동기화 실패 (${attempt}/${MAX_RETRIES}):`, error);
      if (attempt === MAX_RETRIES) {
        console.error('❌ [usePurchaseItems] 포인트 동기화 최종 실패 - 새로고침 필요');
        // TODO: Toast 연동 후 사용자 알림 추가
      } else {
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      }
    }
  }
}

/**
 * 아이템 구매 Mutation
 *
 * 성공 시:
 * - 서버에서 최신 포인트를 조회하여 전역 상태 동기화
 * - 모든 아이템 캐시 무효화 (isOwned 상태 변경되므로)
 *
 * @returns Mutation Result
 *
 * 사용 예시:
 * ```tsx
 * const purchaseMutation = usePurchaseItems();
 *
 * const handlePurchase = async () => {
 *   await purchaseMutation.mutateAsync({ itemIds: [1, 2, 3] });
 * };
 * ```
 */
export function usePurchaseItems(): UseMutationResult<void, Error, PurchaseOperation, unknown> {
  const queryClient = useQueryClient();

  const language = useAppLanguage();
  const mutation = useMutation<void, Error, PurchaseOperation>({
    mutationFn: ({ sessionSnapshot, ...request }) =>
      purchaseOrVerifyOwnership(request, sessionSnapshot, language),
    onSuccess: (_, request) => reconcilePurchase(queryClient, request),
    onError: (error, { sessionSnapshot, items }) => {
      if (error instanceof AvatarVersionBlockedError) return;
      if (!sessionSnapshot || !isSessionCurrent(sessionSnapshot)) return;
      if (items?.some((item) => item.paymentMethod === 'PAID_CURRENCY')) {
        void queryClient.invalidateQueries({ queryKey: paidCurrencyKey(sessionSnapshot) });
      }
      // A lost response may have committed. Refresh ownership and the wallet without retrying payment.
      void queryClient.invalidateQueries({
        queryKey: avatarQueryKeys.sessionItems(sessionSnapshot),
      });
      void queryClient.invalidateQueries({
        queryKey: avatarQueryKeys.catalogProgress(sessionSnapshot),
      });
      void pointService.refreshUserPoint(sessionSnapshot).catch(() => undefined);
    },
    retry: 0, // 포인트 차감 요청은 응답 유실 시 자동으로 재전송하지 않는다.
  });
  return {
    ...mutation,
    mutate: (request, options) =>
      mutation.mutate(
        {
          ...request,
          sessionSnapshot: request.sessionSnapshot ?? getSessionSnapshot(),
        },
        options,
      ),
    mutateAsync: (request, options) =>
      mutation.mutateAsync(
        {
          ...request,
          sessionSnapshot: request.sessionSnapshot ?? getSessionSnapshot(),
        },
        options,
      ),
  };
}

/**
 * 착용 아이템 업데이트 Mutation
 *
 * 성공 시:
 * - 메인 아바타 캐시 무효화
 *
 * @returns Mutation Result
 *
 * 사용 예시:
 * ```tsx
 * const updateMutation = useUpdateEquippedItems();
 *
 * const handleUpdate = async () => {
 *   await updateMutation.mutateAsync({
 *     avatarId: 1,
 *     itemIds: [10, 20, 30],
 *   });
 * };
 * ```
 */
export function useUpdateEquippedItems(): UseMutationResult<
  Avatar,
  Error,
  EquipOperation,
  unknown
> {
  const queryClient = useQueryClient();

  const mutation = useMutation<Avatar, Error, EquipOperation>({
    mutationFn: ({ sessionSnapshot, ...request }) =>
      avatarService.updateEquippedItems(request, sessionSnapshot),
    onSuccess: (avatar, { sessionSnapshot }) => {
      if (!sessionSnapshot || !isSessionCurrent(sessionSnapshot)) return;
      if (avatar.expiredItemIds?.length) {
        void queryClient.invalidateQueries({
          queryKey: avatarQueryKeys.sessionItems(sessionSnapshot),
        });
        void queryClient.invalidateQueries({
          queryKey: avatarQueryKeys.catalogProgress(sessionSnapshot),
        });
      }
      // 메인 아바타 캐시 무효화
      queryClient.invalidateQueries({
        queryKey: avatarQueryKeys.mainAvatar(),
      });
    },
    retry: (failureCount, error) =>
      !(error instanceof AvatarVersionBlockedError) && failureCount < QUERY_OPTIONS.RETRY_COUNT,
  });
  return {
    ...mutation,
    mutate: (request, options) =>
      mutation.mutate(
        {
          ...request,
          sessionSnapshot: request.sessionSnapshot ?? getSessionSnapshot(),
        },
        options,
      ),
    mutateAsync: (request, options) =>
      mutation.mutateAsync(
        {
          ...request,
          sessionSnapshot: request.sessionSnapshot ?? getSessionSnapshot(),
        },
        options,
      ),
  };
}

// ===================================
// Combined Mutations (복합 작업)
// ===================================

/**
 * 구매 + 착용 Combined Mutation
 *
 * 사용 사례: 미보유 아이템 구매 후 바로 착용
 *
 * @returns Mutation Result
 *
 * 사용 예시:
 * ```tsx
 * const purchaseAndEquipMutation = usePurchaseAndEquipItems();
 *
 * const handlePurchaseAndEquip = async () => {
 *   await purchaseAndEquipMutation.mutateAsync({
 *     itemIds: [1, 2, 3],
 *     avatarId: 1,
 *   });
 * };
 * ```
 */
export function usePurchaseAndEquipItems(): UseMutationResult<
  Avatar,
  Error,
  PurchaseAndEquipOperation,
  unknown
> {
  const queryClient = useQueryClient();
  const language = useAppLanguage();
  const scopeId = useId();
  const acknowledged = useRef<{ session: SessionSnapshot; itemIds: Set<number> } | null>(null);

  const mutation = useMutation<Avatar, Error, PurchaseAndEquipOperation>({
    scope: { id: scopeId },
    mutationFn: async ({ itemIds, avatarId, sessionSnapshot }) => {
      if (!sessionSnapshot || !isSessionCurrent(sessionSnapshot))
        throw new SessionSupersededError();
      if (!acknowledged.current || !isSessionCurrent(acknowledged.current.session)) {
        acknowledged.current = { session: sessionSnapshot, itemIds: new Set() };
      }
      const receipt = acknowledged.current;
      const unpurchased = itemIds.filter((id) => !receipt.itemIds.has(id));
      if (unpurchased.length > 0) {
        await purchaseOrVerifyOwnership({ itemIds: unpurchased }, sessionSnapshot, language);
        if (!isSessionCurrent(sessionSnapshot)) throw new SessionSupersededError();
        unpurchased.forEach((id) => receipt.itemIds.add(id));
        await reconcilePurchase(queryClient, { itemIds: unpurchased, sessionSnapshot });
      }

      if (!isSessionCurrent(sessionSnapshot)) throw new SessionSupersededError();
      return await avatarService.updateEquippedItems(
        {
          avatarId,
          itemIds,
        },
        sessionSnapshot,
      );
    },
    onSuccess: (_, { sessionSnapshot }) => {
      if (!sessionSnapshot || !isSessionCurrent(sessionSnapshot)) return;
      queryClient.invalidateQueries({
        queryKey: avatarQueryKeys.mainAvatar(),
      });
    },
    retry: 0, // 복합 작업이므로 재시도 안 함 (롤백 복잡)
  });
  return {
    ...mutation,
    mutate: (request, options) =>
      mutation.mutate(
        {
          ...request,
          sessionSnapshot: request.sessionSnapshot ?? getSessionSnapshot(),
        },
        options,
      ),
    mutateAsync: (request, options) =>
      mutation.mutateAsync(
        {
          ...request,
          sessionSnapshot: request.sessionSnapshot ?? getSessionSnapshot(),
        },
        options,
      ),
  };
}

// ===================================
// Cache Utilities (캐시 유틸리티)
// ===================================

export async function invalidateItemsByType(
  queryClient: ReturnType<typeof useQueryClient>,
  itemTypeId: number,
): Promise<void> {
  await queryClient.invalidateQueries({
    queryKey: avatarQueryKeys.sessionItems(getSessionSnapshot()),
    predicate: ({ queryKey }) => {
      const [, , , , , filters] = queryKey as ReturnType<typeof avatarQueryKeys.itemList>;
      const type = filters.itemTypeId;
      return type === undefined || type === itemTypeId;
    },
  });
}

/**
 * 모든 아바타 관련 캐시 무효화
 *
 * 사용 예시: 로그아웃 시
 */
export function invalidateAllAvatarCache(
  queryClient: ReturnType<typeof useQueryClient>,
): Promise<void> {
  return queryClient.invalidateQueries({
    queryKey: avatarQueryKeys.all,
  });
}

export async function prefetchItems(
  queryClient: ReturnType<typeof useQueryClient>,
  itemTypeId: number,
  language: AppLanguage,
): Promise<void> {
  const session = getSessionSnapshot();
  if (session.userId == null) return;
  await queryClient.prefetchInfiniteQuery({
    ...itemListOptions('dressing', session, language, {
      itemTypeId,
      ownership: 'ALL',
      sort: 'DEFAULT',
      direction: 'ASC',
    }),
    pages: 1,
  });
}
