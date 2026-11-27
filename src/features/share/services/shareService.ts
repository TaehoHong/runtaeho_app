import { t } from '~/i18n';
/**
 * Share Service
 * 공유 이미지 캡처와 공유 sheet 호출을 담당한다.
 */

import type { RefObject } from 'react';
import type { View } from 'react-native';
import { getGeneratedJsSkiaCharacterRuntime } from '~/features/character/runtime/generatedJsSkiaCharacterRuntime';
import { composeShareImage } from './composeShareImage';
import type { ShareResult } from '../models/types';
import { CANVAS_SIZE } from '../constants/shareOptions';

let releaseCapture: ((uri: string) => void) | null = null;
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
      releaseCapture = viewShot.releaseCapture;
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

const releaseIntermediateCapture = (uri: string): void => {
  try {
    releaseCapture?.(uri);
  } catch {
    console.warn('[ShareService] Failed to release intermediate capture');
  }
};

export const captureViewAsImage = async (
  viewRef: RefObject<View | null>,
  _boundsOverride?: ViewBounds
): Promise<string> => {
  await ensureShareDependenciesLoaded();
  if (!viewRef.current || !captureRef) {
    throw new Error('Share export stage is unavailable');
  }

  // The SPUM surface sits behind the navigation stack, outside the RN overlay.
  const scene = await getGeneratedJsSkiaCharacterRuntime().captureAvatar();
  const overlay = await captureRef(viewRef, {
    format: 'png',
    quality: 1,
    result: 'tmpfile',
    ...CANVAS_SIZE,
  });
  try {
    return await composeShareImage(scene, overlay);
  } finally {
    releaseIntermediateCapture(overlay);
  }
};

export const shareImage = async (
  imageUri: string,
  title: string = t("RunTaeho 러닝 기록"),
  message: string = t("오늘도 달렸어요!")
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
        message: t("공유가 취소되었습니다."),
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
        message: t("공유가 취소되었습니다."),
      };
    }

    console.error('[ShareService] Failed to share:', error);
    return {
      success: false,
      message: error.message || t("공유에 실패했습니다."),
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
      message: error.message || t("캡처 및 공유에 실패했습니다."),
    };
  }
};

export const shareService = {
  captureViewAsImage,
  shareImage,
  captureAndShare,
} as const;
