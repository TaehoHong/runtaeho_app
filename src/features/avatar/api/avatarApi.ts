/**
 * 아바타 API 서비스 구현
 *
 * 원칙:
 * - SRP: API 호출만 담당 (데이터 변환은 Mapper에 위임)
 * - DIP: 인터페이스 구현
 * - 백엔드 API 엔드포인트와 1:1 매칭
 *
 * 백엔드 API 매핑:
 * - GET  /api/v1/items                 → getItems()
 * - POST /api/v1/user-items            → purchaseItems()
 * - PUT  /api/v1/avatars/{id}          → updateEquippedItems()
 * - GET  /api/v1/avatars/main          → getMainAvatar()
 */

import { withAvatarVersion } from './avatarVersion';
import { apiClient } from '~/services/api/client';
import { API_ENDPOINTS } from '~/services/api/config';
import { getSessionSnapshot, type SessionSnapshot } from '~/features/auth/stores/authStore';
import type {
  Avatar,
  AvatarCatalogProgress,
  AvatarItemPage,
  GetItemsRequest,
  UpdateEquippedItemsRequest,
} from '../models/Avatar';
import type { PurchaseItemsRequest } from '../models/Item';

type AvatarResponse = Avatar | (Omit<Avatar, 'items'> & { avatarItems: Avatar['items'] });

function toAvatar(data: AvatarResponse): Avatar {
  if ('items' in data) return data;
  const { avatarItems, ...avatar } = data;
  return { ...avatar, items: avatarItems };
}

async function getItemPage(
  url: string,
  request: GetItemsRequest,
  sessionSnapshot = getSessionSnapshot(),
  signal?: AbortSignal,
): Promise<AvatarItemPage> {
  const { data } = await apiClient.get<AvatarItemPage>(url, {
    params: { ...request, cursor: request.cursor ?? undefined },
    sessionSnapshot,
    ...(signal ? { signal } : {}),
  });
  return {
    ...data,
    content: data.content.map((item) => (item.tier ? { ...item, grade: item.tier } : item)),
  };
}

/**
 * 아바타 API 서비스 구현체
 */
export const avatarService = {
  getItems: (request: GetItemsRequest, sessionSnapshot?: SessionSnapshot, signal?: AbortSignal) =>
    getItemPage(API_ENDPOINTS.ITEMS.BASE, request, sessionSnapshot, signal),

  getCatalogItems: (
    request: GetItemsRequest,
    sessionSnapshot?: SessionSnapshot,
    signal?: AbortSignal,
  ) => getItemPage(API_ENDPOINTS.ITEMS.CATALOG, request, sessionSnapshot, signal),

  getCatalogProgress: async (
    sessionSnapshot = getSessionSnapshot(),
    signal?: AbortSignal,
  ): Promise<AvatarCatalogProgress> => {
    const { data } = await apiClient.get<AvatarCatalogProgress>(
      API_ENDPOINTS.ITEMS.CATALOG_PROGRESS,
      {
        sessionSnapshot,
        ...(signal ? { signal } : {}),
      },
    );
    return data;
  },

  /**
   * 아이템 구매
   *
   * 백엔드 API: POST /api/v1/user-items
   * 결제 수단과 표시 가격을 함께 전달한다. 구버전 카탈로그는 itemIds를 사용한다.
   */
  purchaseItems: async (
    request: PurchaseItemsRequest,
    sessionSnapshot: SessionSnapshot = getSessionSnapshot(),
  ): Promise<void> => {
    await withAvatarVersion((headers) =>
      apiClient.post(
        API_ENDPOINTS.USER_ITEMS.PURCHASE_ITEMS,
        request.items ? { items: request.items } : { itemIds: request.itemIds },
        { sessionSnapshot, headers },
      ),
    );
  },

  /**
   * 착용 아이템 업데이트
   *
   * 백엔드 API: PUT /api/v1/avatars/{avatarId}
   * Request Body: { itemIds: number[], hairColor?: string }
   */
  updateEquippedItems: async (
    request: UpdateEquippedItemsRequest,
    sessionSnapshot: SessionSnapshot = getSessionSnapshot(),
  ): Promise<Avatar> => {
    const { data } = await withAvatarVersion((headers) =>
      apiClient.put<AvatarResponse>(
        API_ENDPOINTS.AVATAR.UPDATE_EQUIPPED_ITEMS(request.avatarId),
        { itemIds: request.itemIds, hairColor: request.hairColor },
        { sessionSnapshot, headers },
      ),
    );
    return toAvatar(data);
  },

  replaceExpired: async (avatarId: number, sessionSnapshot: SessionSnapshot): Promise<Avatar> => {
    const { data } = await withAvatarVersion((headers) =>
      apiClient.post<AvatarResponse>(API_ENDPOINTS.AVATAR.REPLACE_EXPIRED(avatarId), null, {
        headers,
        sessionSnapshot,
      }),
    );
    return toAvatar(data);
  },

  /**
   * 메인 아바타 조회
   *
   * 백엔드 API: GET /api/v1/avatars/main
   */
  getMainAvatar: async (
    sessionSnapshot: SessionSnapshot = getSessionSnapshot(),
  ): Promise<Avatar> => {
    const { data } = await apiClient.get<AvatarResponse>(API_ENDPOINTS.AVATAR.MAIN, {
      sessionSnapshot,
    });

    return toAvatar(data);
  },
};
