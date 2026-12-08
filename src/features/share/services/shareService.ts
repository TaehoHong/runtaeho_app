import { t } from '~/i18n';
/**
 * Share Service
 * 공유 이미지 캡처와 공유 sheet 호출을 담당한다.
 */

import type { RefObject } from 'react';
import type { View } from 'react-native';
import { captureSpumScenePicture } from '~/features/character/components/SpumUnityCharacterSurface';
import { composeShareImage } from './composeShareImage';
import type { ShareResult } from '../models/types';
import { CANVAS_SIZE } from '../constants/shareOptions';

let releaseCapture: ((uri: string) => void) | null = null;
let captureRef: ((viewRef: RefObject<View | null>, options?: object) => Promise<string>) | null =
  null;
let Share: typeof import('react-native-share').default | null = null;

export interface ViewBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

const ensureShareDependenciesLoaded = async () => {
  if (!captureRef) {
    try {
      const viewShot = await import('react-native-view-shot').catch(() =>
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require('react-native-view-shot'),
      );
      captureRef = viewShot.captureRef;
      releaseCapture = viewShot.releaseCapture;
    } catch (error) {
      console.warn('[ShareService] react-native-view-shot not available:', error);
    }
  }

  if (!Share) {
    try {
      const shareModule = await import('react-native-share').catch(() =>
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require('react-native-share'),
      );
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
  _boundsOverride?: ViewBounds,
  isCurrent: () => boolean = () => true,
): Promise<string> => {
  if (!isCurrent()) throw new Error('Share export was interrupted');
  const scene = await captureSpumScenePicture(CANVAS_SIZE);
  try {
    await ensureShareDependenciesLoaded();
    if (!isCurrent() || !viewRef.current || !captureRef) {
      throw new Error('Share export stage is unavailable');
    }
    const overlay = await captureRef(viewRef, {
      format: 'png',
      quality: 1,
      result: 'tmpfile',
      ...CANVAS_SIZE,
    });
    try {
      if (!isCurrent()) throw new Error('Share export was interrupted');
      return await composeShareImage(scene, overlay);
    } finally {
      releaseIntermediateCapture(overlay);
    }
  } finally {
    scene.dispose();
  }
};

export const shareImage = async (
  imageUri: string,
  title: string = t('RunTaeho 러닝 기록'),
  message: string = t('오늘도 달렸어요!'),
  isCurrent: () => boolean = () => true,
): Promise<ShareResult> => {
  await ensureShareDependenciesLoaded();

  if (!isCurrent()) return { success: false, cancelled: true };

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

    if (('dismissedAction' in result && result.dismissedAction) || result.success === false) {
      return {
        success: false,
        cancelled: true,
      };
    }

    if (!isCurrent()) return { success: false, cancelled: true };
    return {
      success: true,
      ...('app' in result && typeof result.app === 'string' ? { app: result.app } : {}),
    };
  } catch (error) {
    if (!isCurrent() || (error instanceof Error && error.message.includes('User did not share'))) {
      return {
        success: false,
        cancelled: true,
      };
    }

    console.error('[ShareService] Failed to share:', error);
    return {
      success: false,
      message: t('공유에 실패했습니다.'),
    };
  }
};

export const captureAndShare = async (
  viewRef: RefObject<View | null>,
  title?: string,
  message?: string,
  boundsOverride?: ViewBounds,
  isCurrent: () => boolean = () => true,
): Promise<ShareResult> => {
  try {
    const imageUri = await captureViewAsImage(viewRef, boundsOverride, isCurrent);
    return await shareImage(imageUri, title, message, isCurrent);
  } catch (error) {
    if (!isCurrent()) return { success: false, cancelled: true };
    console.error('[ShareService] captureAndShare failed:', error);
    return {
      success: false,
      message: t('캡처 및 공유에 실패했습니다.'),
    };
  }
};

export const shareService = {
  captureViewAsImage,
  shareImage,
  captureAndShare,
} as const;
