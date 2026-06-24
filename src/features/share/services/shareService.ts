/**
 * Share Service
 * 공유 이미지 캡처와 공유 sheet 호출을 담당한다.
 */

import type { RefObject } from 'react';
import type { View } from 'react-native';
import type { ShareResult } from '../models/types';
import { CANVAS_SIZE } from '../constants/shareOptions';

let captureRef: ((viewRef: RefObject<View | null>, options?: object) => Promise<string>) | null = null;
let Share: { open: (options: object) => Promise<any> } | null = null;

export interface ViewBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

const ensureShareDependenciesLoaded = async () => {
  if (!captureRef) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const viewShot = await import('react-native-view-shot').catch(() => require('react-native-view-shot'));
      captureRef = viewShot.captureRef;
    } catch (error) {
      console.warn('[ShareService] react-native-view-shot not available:', error);
    }
  }

  if (!Share) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const shareModule = await import('react-native-share').catch(() => require('react-native-share'));
      Share = shareModule.default;
    } catch (error) {
      console.warn('[ShareService] react-native-share not available:', error);
    }
  }
};

const captureStageImage = async (
  viewRef: RefObject<View | null>
): Promise<string> => {
  if (!captureRef) {
    throw new Error('View capture is not available');
  }

  return captureRef(viewRef, {
    format: 'png',
    quality: 1,
    result: 'tmpfile',
    width: CANVAS_SIZE.width,
    height: CANVAS_SIZE.height,
  });
};

export const captureViewAsImage = async (
  viewRef: RefObject<View | null>,
  _boundsOverride?: ViewBounds
): Promise<string> => {
  await ensureShareDependenciesLoaded();

  try {
    return await captureStageImage(viewRef);
  } catch (error) {
    console.error('[ShareService] Failed to capture view:', error);
    throw error;
  }
};

export const shareImage = async (
  imageUri: string,
  title: string = 'RunTaeho 러닝 기록',
  message: string = '오늘도 달렸어요!'
): Promise<ShareResult> => {
  await ensureShareDependenciesLoaded();

  if (!Share) {
    throw new Error('react-native-share is not available');
  }

  try {
    const result = await Share.open({
      title,
      message,
      url: imageUri,
      type: 'image/png',
      failOnCancel: false,
    });

    if (result.dismissedAction) {
      return {
        success: false,
        message: '공유가 취소되었습니다.',
      };
    }

    return {
      success: true,
      app: result.app,
    };
  } catch (error: any) {
    if (error.message?.includes('User did not share')) {
      return {
        success: false,
        message: '공유가 취소되었습니다.',
      };
    }

    console.error('[ShareService] Failed to share:', error);
    return {
      success: false,
      message: error.message || '공유에 실패했습니다.',
    };
  }
};

export const captureAndShare = async (
  viewRef: RefObject<View | null>,
  title?: string,
  message?: string,
  boundsOverride?: ViewBounds
): Promise<ShareResult> => {
  try {
    const imageUri = await captureViewAsImage(viewRef, boundsOverride);
    return await shareImage(imageUri, title, message);
  } catch (error: any) {
    console.error('[ShareService] captureAndShare failed:', error);
    return {
      success: false,
      message: error.message || '캡처 및 공유에 실패했습니다.',
    };
  }
};

export const shareService = {
  captureViewAsImage,
  shareImage,
  captureAndShare,
} as const;
