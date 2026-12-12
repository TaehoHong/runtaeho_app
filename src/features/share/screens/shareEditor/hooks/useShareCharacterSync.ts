import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { t } from '~/i18n';
import * as FileSystem from 'expo-file-system/legacy';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import type { BackgroundOption, CharacterTransform, PoseOption } from '../../../models/types';
import {
  CANVAS_SIZE,
  DEFAULT_BACKGROUND,
  DEFAULT_POSE,
  INITIAL_CHARACTER_TRANSFORM,
} from '../../../constants/shareOptions';
import type { CharacterReadyEvent } from '~/stores/character/characterStore';
import { useCharacterBootstrap } from '~/features/character/session/hooks';
import { characterService } from '~/features/character/session/services/CharacterService';
import type { CharacterMotion } from '~/features/character/runtime/CharacterMotion';
import type { Item } from '~/features/avatar';
import { getSessionSnapshot, isSessionCurrent } from '~/features/auth/stores/authStore';
import { useCharacterStore } from '~/stores/character/characterStore';
import { useUserStore } from '~/stores/user/userStore';
import { isShareSurfaceAttached } from './shareCharacterSurfaceReady';

const VALID_POSE_MOTIONS: CharacterMotion[] = ['IDLE', 'MOVE', 'ATTACK', 'DAMAGED', 'DEATH'];
const POSITION_UPDATE_INTERVAL_MS = 16;

// The portrait canvas crops both sides of the square character scene.
const toSceneX = (x: number) => 0.5 + (x - 0.5) * (CANVAS_SIZE.width / CANVAS_SIZE.height);

type BackgroundPhoto = { uri: string; pending: Promise<string> };

interface UseShareCharacterSyncOptions {
  selectedBackground: BackgroundOption;
  selectBackground: (background: BackgroundOption) => void;
  selectedPose: PoseOption;
  characterTransform: CharacterTransform;
  avatarVisible: boolean;
  animationTime: number;
}

interface UseShareCharacterSyncValue {
  isLoading: boolean;
  isCharacterReady: boolean;
  handleCharacterReady: (event: CharacterReadyEvent) => void;
  syncBackground: (background: BackgroundOption) => Promise<void>;
  syncPose: (pose: PoseOption, animationTime: number) => Promise<void>;
  syncCharacterPosition: (x: number, y: number) => void;
  syncCharacterScale: (scale: number) => void;
  syncCharacterRotation: (rotation: number) => void;
  syncCharacterVisibility: (visible: boolean) => void;
  syncAnimationTime: (time: number) => void;
  resetShareEditorCharacterState: (isCurrent?: () => boolean) => Promise<void>;
  restoreRunningResultDefaults: (isCurrent?: () => boolean) => Promise<void>;
  prepareSceneForCapture: (isCurrent: () => boolean) => Promise<void>;
}

const resizeImageToBase64 = async (uri: string, maxSize: number = 1080): Promise<string> => {
  try {
    const manipResult = await manipulateAsync(
      uri,
      [{ resize: { width: maxSize, height: maxSize } }],
      { compress: 0.8, format: SaveFormat.JPEG },
    );

    try {
      return await FileSystem.readAsStringAsync(manipResult.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
    } finally {
      if (manipResult.uri !== uri) {
        await FileSystem.deleteAsync(manipResult.uri, { idempotent: true }).catch(() => {
          console.warn('[useShareCharacterSync] Failed to remove resized background');
        });
      }
    }
  } catch (error) {
    console.error('[useShareCharacterSync] resizeImageToBase64 error:', error);
    throw error;
  }
};

const toCharacterMotion = (trigger: string): CharacterMotion => {
  if (VALID_POSE_MOTIONS.includes(trigger as CharacterMotion)) {
    return trigger as CharacterMotion;
  }

  return 'IDLE';
};

export const useShareCharacterSync = ({
  selectedBackground,
  selectBackground,
  selectedPose,
  characterTransform,
  avatarVisible,
  animationTime,
}: UseShareCharacterSyncOptions): UseShareCharacterSyncValue => {
  const currentUser = useUserStore((state) => state.currentUser);
  const equippedItems = useUserStore((state) => state.equippedItems);
  const hairColor = useUserStore((state) => state.hairColor);

  const [isInitializing, setIsInitializing] = useState(true);
  const [hasInitializedCharacter, setHasInitializedCharacter] = useState(false);
  const lastAnimationTimeCallRef = useRef(0);
  const initRequestIdRef = useRef(0);
  const isInitializingRef = useRef(false);
  const restoreInFlightRef = useRef<Promise<void> | null>(null);
  const hasRestoredDefaultsRef = useRef(false);
  const backgroundRequestIdRef = useRef(0);
  const backgroundPhotoRef = useRef<BackgroundPhoto | null>(null);
  const appliedBackgroundRef = useRef<{
    background: BackgroundOption;
    photo: BackgroundPhoto | null;
  }>({
    background: DEFAULT_BACKGROUND,
    photo: null,
  });
  const visualOperationIdRef = useRef(0);
  const latestVisualStateRef = useRef({
    selectedBackground,
    selectedPose,
    characterTransform,
    avatarVisible,
    animationTime,
  });
  latestVisualStateRef.current = {
    selectedBackground,
    selectedPose,
    characterTransform,
    avatarVisible,
    animationTime,
  };

  const getInitialAvatarPayload = useCallback(() => {
    if (!currentUser) {
      return null;
    }

    const items = Object.values(equippedItems).filter((item): item is Item => !!item);

    return {
      items,
      hairColor,
    };
  }, [currentUser, equippedItems, hairColor]);

  const {
    isReady: isCharacterReady,
    handleCharacterReady,
    canSendMessage,
    isInitialAvatarSynced,
    startCharacter,
  } = useCharacterBootstrap({
    waitForAvatar: false,
    timeout: 3000,
    autoStart: false,
    getInitialAvatarPayload,
  });

  const previousCanSendMessageRef = useRef(canSendMessage);
  const isSurfaceVisible = useCharacterStore((state) => state.isSurfaceVisible);
  const activeViewport = useCharacterStore((state) => state.activeViewport);
  const renderedViewport = useCharacterStore((state) => state.renderedViewport);

  useEffect(() => {
    startCharacter();
  }, [startCharacter]);

  const applyBackgroundToCharacter = useCallback(
    async (background: BackgroundOption, requestId = backgroundRequestIdRef.current) => {
      if (requestId !== backgroundRequestIdRef.current) return;
      const session = getSessionSnapshot();
      const isCurrent = () =>
        requestId === backgroundRequestIdRef.current && isSessionCurrent(session);
      if (background.type === 'scene' && background.sceneId) {
        await characterService.setBackground(background.sceneId);
      } else if (background.type === 'photo' && background.photoUri) {
        const uri = background.photoUri;
        if (backgroundPhotoRef.current?.uri !== uri) {
          backgroundPhotoRef.current = { uri, pending: resizeImageToBase64(uri) };
        }
        try {
          const photo = await backgroundPhotoRef.current.pending;
          if (!isCurrent()) return;
          await characterService.setBackgroundFromPhoto(photo);
        } catch (error) {
          if (!isCurrent()) return;
          backgroundPhotoRef.current = appliedBackgroundRef.current.photo;
          latestVisualStateRef.current.selectedBackground = appliedBackgroundRef.current.background;
          selectBackground(appliedBackgroundRef.current.background);
          throw error;
        }
      } else if (background.type === 'color' && typeof background.source === 'string') {
        await characterService.setBackgroundColor(background.source);
      }
      if (!isCurrent()) return;
      if (background.type !== 'photo') backgroundPhotoRef.current = null;
      appliedBackgroundRef.current = { background, photo: backgroundPhotoRef.current };
    },
    [selectBackground],
  );

  const applyDefaultCharacterVisualState = useCallback(
    async (operationId = visualOperationIdRef.current, isCurrent: () => boolean = () => true) => {
      const assertCurrent = () => {
        if (!isCurrent() || operationId !== visualOperationIdRef.current)
          throw new Error('Character visual operation superseded');
      };
      assertCurrent();
      await applyBackgroundToCharacter(DEFAULT_BACKGROUND);
      assertCurrent();
      await characterService.setCharacterPosition(
        toSceneX(INITIAL_CHARACTER_TRANSFORM.x),
        1 - INITIAL_CHARACTER_TRANSFORM.y,
      );
      assertCurrent();
      await characterService.setCharacterScale(INITIAL_CHARACTER_TRANSFORM.scale);
      assertCurrent();
      await characterService.setCharacterRotation(INITIAL_CHARACTER_TRANSFORM.rotation ?? 0);
      assertCurrent();
      await characterService.setCharacterVisible(true);
    },
    [applyBackgroundToCharacter],
  );

  const applyDefaultShareEditorCharacterState = useCallback(
    async (isCurrent: () => boolean) => {
      const operationId = visualOperationIdRef.current;
      await applyDefaultCharacterVisualState(operationId, isCurrent);
      if (!isCurrent() || operationId !== visualOperationIdRef.current) return;
      await characterService.setPoseForSlider(toCharacterMotion(DEFAULT_POSE.trigger));
      if (!isCurrent() || operationId !== visualOperationIdRef.current) return;
      await characterService.setAnimationNormalizedTime(0);
    },
    [applyDefaultCharacterVisualState],
  );

  const runCharacterInitialization = useCallback(
    async (requestId: number) => {
      const operationId = visualOperationIdRef.current;
      const backgroundRequestId = backgroundRequestIdRef.current;
      const isCurrent = () => operationId === visualOperationIdRef.current;
      const initialized = await characterService.runWhenReady(
        async () => {
          if (!isCurrent()) return;
          await applyBackgroundToCharacter(
            latestVisualStateRef.current.selectedBackground,
            backgroundRequestId,
          );
          if (!isCurrent()) return;
          await characterService.setPoseForSlider(
            toCharacterMotion(latestVisualStateRef.current.selectedPose.trigger),
          );
          if (!isCurrent()) return;
          await characterService.setAnimationNormalizedTime(
            latestVisualStateRef.current.animationTime,
          );
          if (!isCurrent()) return;
          await characterService.setCharacterPosition(
            toSceneX(latestVisualStateRef.current.characterTransform.x),
            1 - latestVisualStateRef.current.characterTransform.y,
          );
          if (!isCurrent()) return;
          await characterService.setCharacterScale(
            latestVisualStateRef.current.characterTransform.scale,
          );
          if (!isCurrent()) return;
          await characterService.setCharacterRotation(
            latestVisualStateRef.current.characterTransform.rotation ?? 0,
          );
          if (!isCurrent()) return;
          await characterService.setCharacterVisible(latestVisualStateRef.current.avatarVisible);
        },
        { waitForAvatar: false, timeoutMs: 3000, forceReadyOnTimeout: true },
      );

      if (initRequestIdRef.current !== requestId) {
        return;
      }

      if (initialized) {
        setHasInitializedCharacter(true);
      }
    },
    [applyBackgroundToCharacter],
  );

  const restoreRunningResultDefaults = useCallback(
    async (isCurrent: () => boolean = () => true) => {
      if (hasRestoredDefaultsRef.current) {
        return;
      }

      if (restoreInFlightRef.current) {
        await restoreInFlightRef.current;
        return;
      }

      backgroundRequestIdRef.current += 1;
      const operationId = ++visualOperationIdRef.current;
      const restoreTask = (async () => {
        const restored = await characterService.runWhenReady(
          async () => {
            await applyDefaultCharacterVisualState(operationId, isCurrent);
            if (!isCurrent() || operationId !== visualOperationIdRef.current)
              throw new Error('Character restore superseded');
            await characterService.stopCharacter();
          },
          { waitForAvatar: false, timeoutMs: 3000, forceReadyOnTimeout: true },
        );

        if (!restored || !isCurrent() || operationId !== visualOperationIdRef.current) {
          throw new Error('Failed to restore running result defaults');
        }
      })();

      restoreInFlightRef.current = restoreTask;

      try {
        await restoreTask;
        hasRestoredDefaultsRef.current = true;
      } catch (error) {
        console.error('[useShareCharacterSync] Failed to restore running result defaults:', error);
        throw error;
      } finally {
        restoreInFlightRef.current = null;
      }
    },
    [applyDefaultCharacterVisualState],
  );

  useEffect(() => {
    const wasCanSendMessage = previousCanSendMessageRef.current;
    previousCanSendMessageRef.current = canSendMessage;

    if (wasCanSendMessage && !canSendMessage) {
      console.warn(
        '[useShareCharacterSync] Character message channel disconnected - waiting for recovery',
      );
      initRequestIdRef.current += 1;
      backgroundRequestIdRef.current += 1;
      visualOperationIdRef.current += 1;
      isInitializingRef.current = false;
      setHasInitializedCharacter(false);
      setIsInitializing(true);
    }
  }, [canSendMessage]);

  useEffect(() => {
    if (
      !canSendMessage ||
      !isInitialAvatarSynced ||
      hasInitializedCharacter ||
      isInitializingRef.current
    ) {
      return;
    }

    const requestId = initRequestIdRef.current + 1;
    initRequestIdRef.current = requestId;
    isInitializingRef.current = true;
    setIsInitializing(true);
    hasRestoredDefaultsRef.current = false;

    void runCharacterInitialization(requestId)
      .catch((error) => {
        if (initRequestIdRef.current !== requestId) {
          return;
        }

        console.error('[useShareCharacterSync] Failed to initialize Character:', error);
      })
      .finally(() => {
        if (initRequestIdRef.current !== requestId) {
          return;
        }

        isInitializingRef.current = false;
        setIsInitializing(false);
      });
  }, [canSendMessage, hasInitializedCharacter, isInitialAvatarSynced, runCharacterInitialization]);

  useEffect(() => {
    return () => {
      initRequestIdRef.current += 1;
      backgroundRequestIdRef.current += 1;
      visualOperationIdRef.current += 1;
      isInitializingRef.current = false;

      backgroundPhotoRef.current = null;
    };
  }, []);

  const syncBackground = useCallback(
    async (background: BackgroundOption) => {
      // Capture can start before React commits the selection.
      latestVisualStateRef.current.selectedBackground = background;
      const requestId = ++backgroundRequestIdRef.current;
      if (restoreInFlightRef.current) visualOperationIdRef.current += 1;
      hasRestoredDefaultsRef.current = false;
      if (!canSendMessage) {
        return;
      }

      try {
        await applyBackgroundToCharacter(background, requestId);
      } catch (error) {
        if (background.type === 'photo' && requestId === backgroundRequestIdRef.current) {
          Alert.alert(t('오류'), t('사진을 불러오는 중 오류가 발생했습니다.'));
        }
        console.error('[useShareCharacterSync] Failed to change Character background:', error);
      }
    },
    [applyBackgroundToCharacter, canSendMessage],
  );

  const syncPose = useCallback(
    async (pose: PoseOption, nextAnimationTime: number) => {
      if (!canSendMessage) {
        return;
      }

      const operationId = visualOperationIdRef.current;
      try {
        await characterService.setPoseForSlider(toCharacterMotion(pose.trigger));
        if (operationId !== visualOperationIdRef.current) return;

        await characterService.setAnimationNormalizedTime(nextAnimationTime);
      } catch (error) {
        console.error('[useShareCharacterSync] Failed to change pose:', error);
      }
    },
    [canSendMessage],
  );

  const syncCharacterPosition = useCallback(
    (x: number, y: number) => {
      if (!canSendMessage) {
        return;
      }

      characterService.setCharacterPosition(toSceneX(x), 1 - y).catch((error) => {
        console.warn('[useShareCharacterSync] Position update failed:', error);
      });
    },
    [canSendMessage],
  );

  const syncCharacterScale = useCallback(
    (scale: number) => {
      if (!canSendMessage) {
        return;
      }

      characterService.setCharacterScale(scale).catch((error) => {
        console.warn('[useShareCharacterSync] Scale update failed:', error);
      });
    },
    [canSendMessage],
  );

  const syncCharacterRotation = useCallback(
    (rotation: number) => {
      if (!canSendMessage) {
        return;
      }

      characterService.setCharacterRotation(rotation).catch((error) => {
        console.warn('[useShareCharacterSync] Rotation update failed:', error);
      });
    },
    [canSendMessage],
  );

  const syncCharacterVisibility = useCallback(
    (visible: boolean) => {
      if (!canSendMessage) {
        return;
      }

      characterService.setCharacterVisible(visible).catch((error) => {
        console.error('[useShareCharacterSync] Failed to toggle avatar visibility:', error);
      });
    },
    [canSendMessage],
  );

  const syncAnimationTime = useCallback(
    (time: number) => {
      const now = Date.now();
      if (now - lastAnimationTimeCallRef.current < POSITION_UPDATE_INTERVAL_MS) {
        return;
      }

      lastAnimationTimeCallRef.current = now;

      if (!canSendMessage) {
        return;
      }

      characterService.setAnimationNormalizedTime(time).catch((error) => {
        console.warn('[useShareCharacterSync] Animation time update failed:', error);
      });
    },
    [canSendMessage],
  );

  const resetShareEditorCharacterState = useCallback(
    async (isCurrent: () => boolean = () => true) => {
      backgroundRequestIdRef.current += 1;
      visualOperationIdRef.current += 1;
      if (!canSendMessage) {
        return;
      }

      try {
        await applyDefaultShareEditorCharacterState(isCurrent);
      } catch (error) {
        console.error('[useShareCharacterSync] Failed to reset Character state:', error);
      }
    },
    [applyDefaultShareEditorCharacterState, canSendMessage],
  );

  const prepareSceneForCapture = useCallback(
    async (isCurrent: () => boolean) => {
      const operation = ++visualOperationIdRef.current;
      const request = ++backgroundRequestIdRef.current;
      const checkCurrent = () => {
        if (
          !isCurrent() ||
          operation !== visualOperationIdRef.current ||
          request !== backgroundRequestIdRef.current
        ) {
          throw new Error('Share scene preparation was interrupted');
        }
      };

      checkCurrent();
      const { selectedBackground, selectedPose, animationTime, characterTransform, avatarVisible } =
        latestVisualStateRef.current;
      await applyBackgroundToCharacter(selectedBackground, request);
      checkCurrent();
      await characterService.setPoseForSlider(toCharacterMotion(selectedPose.trigger));
      checkCurrent();
      await characterService.setAnimationNormalizedTime(animationTime);
      checkCurrent();
      await characterService.setCharacterPosition(
        toSceneX(characterTransform.x),
        1 - characterTransform.y,
      );
      checkCurrent();
      await characterService.setCharacterScale(characterTransform.scale);
      checkCurrent();
      await characterService.setCharacterRotation(characterTransform.rotation ?? 0);
      checkCurrent();
      await characterService.setCharacterVisible(avatarVisible);
      checkCurrent();
    },
    [applyBackgroundToCharacter],
  );

  const shareSurfaceAttached = isShareSurfaceAttached(
    activeViewport,
    renderedViewport,
    isSurfaceVisible,
  );

  return {
    isLoading: isInitializing || !shareSurfaceAttached,
    isCharacterReady,
    handleCharacterReady,
    syncBackground,
    syncPose,
    syncCharacterPosition,
    syncCharacterScale,
    syncCharacterRotation,
    syncCharacterVisibility,
    syncAnimationTime,
    resetShareEditorCharacterState,
    restoreRunningResultDefaults,
    prepareSceneForCapture,
  };
};
