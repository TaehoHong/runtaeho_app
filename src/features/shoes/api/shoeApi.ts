/**
 * Shoe Service
 */

import {
  getSessionSnapshot,
  isSessionCurrent,
  type SessionSnapshot,
} from '~/features/auth/stores/authStore';
import { SessionSupersededError } from '~/utils/storage/errors';
import { apiClient } from '../../../services/api/client';
import { API_ENDPOINTS } from '../../../services/api/config';
import type { AddShoeDto, PatchShoeDto, Shoe, ShoeListRequest } from '../models/Shoe';
import type { CursorResult } from '~/shared/utils/dto/CursorResult';

export const shoeService = {
  /**
   * 신발 목록 조회 (커서 기반)
   */
  getShoesCursor: async (
    params: ShoeListRequest,
    options?: { signal?: AbortSignal; sessionSnapshot?: SessionSnapshot },
  ): Promise<CursorResult<Shoe>> => {
    const { data } = await apiClient.get<CursorResult<Shoe>>(API_ENDPOINTS.SHOE.BASE, {
      ...options,
      params: {
        paged: true,
        cursor: params.cursor,
        isEnabled: params.isEnabled,
        size: params.size || 10,
      },
    });
    return data;
  },

  /**
   * 모든 신발 조회
   */
  getAllShoes: async (
    params?: { isEnabled?: boolean | undefined },
    signal?: AbortSignal,
  ): Promise<Shoe[]> => {
    const sessionSnapshot = getSessionSnapshot();
    const shoes: Shoe[] = [];
    let cursor: number | undefined;
    while (true) {
      const page = await shoeService.getShoesCursor(
        { isEnabled: params?.isEnabled, size: 20, cursor },
        { sessionSnapshot, ...(signal ? { signal } : {}) },
      );
      if (!isSessionCurrent(sessionSnapshot)) throw new SessionSupersededError();
      shoes.push(...page.content);
      if (!page.hasNext) return shoes;

      const nextCursor = page.cursor;
      if (
        nextCursor == null ||
        !Number.isSafeInteger(nextCursor) ||
        nextCursor <= 0 ||
        (cursor !== undefined && nextCursor >= cursor)
      ) {
        throw new Error('Invalid shoe list cursor');
      }
      cursor = nextCursor;
    }
  },

  /**
   * 신발 추가
   */
  addShoe: async (addShoeDto: AddShoeDto): Promise<Shoe> => {
    const { data } = await apiClient.post<Shoe>(API_ENDPOINTS.SHOE.BASE, addShoeDto);
    return data;
  },

  /**
   * 신발 수정
   */
  patchShoe: async (patchShoeDto: PatchShoeDto): Promise<Shoe> => {
    const { data } = await apiClient.patch<Shoe>(
      API_ENDPOINTS.SHOE.PATCH(patchShoeDto.id),
      patchShoeDto,
    );
    return data;
  },

  updateToMain: async (shoeId: number): Promise<void> => {
    await apiClient.post<void>(API_ENDPOINTS.SHOE.UPDATE_TO_MAIN(shoeId));
  },
};
