import { useCallback, useEffect, useRef, useState } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import type {
  BackgroundOption,
  CharacterTransform,
  PoseOption,
} from '../models/types';
import {
  DEFAULT_BACKGROUND,
  DEFAULT_POSE,
  INITIAL_CHARACTER_TRANSFORM,
} from '../constants/shareOptions';
import {
  useCharacterBootstrap,
  type CharacterReadyEvent,
} from '~/features/character/hooks/useCharacterBootstrap';
import type { CharacterMotion } from '~/features/character/runtime/CharacterRuntime';
import { getCharacterRuntime } from '~/features/character/runtime/characterRuntimeAccessor';
import type { Item } from '~/features/avatar';
import { useUserStore } from '~/stores/user/userStore';

const VALID_POSE_MOTIONS: CharacterMotion[] = ['IDLE', 'MOVE', 'ATTACK', 'DAMAGED', 'DEATH'];
const POSITION_UPDATE_INTERVAL_MS = 16;

interface UseShareCharacterSyncOptions {
  selectedBackground: BackgroundOption;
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
  syncPose: (pose: PoseOption, animationTime?: number) => Promise<void>;
  syncCharacterPosition: (x: number, y: number) => void;
  syncCharacterScale: (scale: number) => void;
  syncCharacterRotation: (rotation: number) => void;
  syncCharacterVisibility: (visible: boolean) => void;
  syncAnimationTime: (time: number) => void;
  syncCurrentEditorState: () => Promise<boolean>;
  resetShareEditorCharacterState: () => Promise<void>;
  restoreRunningResultDefaults: () => Promise<void>;
}

const resizeImageToBase64 = async (
  uri: string,
  maxSize: number = 1080
): Promise<string> => {
  try {
    const manipResult = await manipulateAsync(
      uri,
      [{ resize: { width: maxSize, height: maxSize } }],
      { compress: 0.8, format: SaveFormat.JPEG }
    );

    return await FileSystem.readAsStringAsync(manipResult.uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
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
    startCharacterRuntime,
  } = useCharacterBootstrap({
    waitForAvatar: false,
    timeout: 3000,
    autoStart: false,
    getInitialAvatarPayload,
  });

  const previousCanSendMessageRef = useRef(canSendMessage);
  useEffect(() => {
    startCharacterRuntime();
  }, [startCharacterRuntime]);

  const applyBackgroundToCharacter = useCallback(async (background: BackgroundOption) => {
    if (background.type === 'scene' && background.sceneBackgroundId) {
      await getCharacterRuntime().setBackground(background.sceneBackgroundId);
      return;
    }

    if (background.type === 'photo' && background.photoUri) {
      await getCharacterRuntime().setBackgroundFromPhoto(
        await resizeImageToBase64(background.photoUri)
      );
      return;
    }

    if (background.type === 'color' && typeof background.source === 'string') {
      await getCharacterRuntime().setBackgroundColor(background.source);
    }
  }, []);

  const applyDefaultCharacterVisualState = useCallback(async () => {
    await applyBackgroundToCharacter(DEFAULT_BACKGROUND);
    await getCharacterRuntime().setCharacterPosition(
      INITIAL_CHARACTER_TRANSFORM.x,
      1 - INITIAL_CHARACTER_TRANSFORM.y
    );
    await getCharacterRuntime().setCharacterScale(INITIAL_CHARACTER_TRANSFORM.scale);
    await getCharacterRuntime().setCharacterRotation(INITIAL_CHARACTER_TRANSFORM.rotation ?? 0);
    await getCharacterRuntime().setCharacterVisible(true);
  }, [applyBackgroundToCharacter]);

  const applyDefaultShareEditorCharacterState = useCallback(async () => {
    await applyDefaultCharacterVisualState();
    await getCharacterRuntime().setPoseForSlider(toCharacterMotion(DEFAULT_POSE.trigger));
    await getCharacterRuntime().setAnimationNormalizedTime(0);
  }, [applyDefaultCharacterVisualState]);

  const applyCurrentShareEditorCharacterState = useCallback(async () => {
    await applyBackgroundToCharacter(selectedBackground);
    await getCharacterRuntime().setPoseForSlider(toCharacterMotion(selectedPose.trigger));
    await getCharacterRuntime().setAnimationNormalizedTime(animationTime);
    await getCharacterRuntime().setCharacterPosition(
      characterTransform.x,
      1 - characterTransform.y
    );
    await getCharacterRuntime().setCharacterScale(characterTransform.scale);
    await getCharacterRuntime().setCharacterRotation(characterTransform.rotation ?? 0);
    await getCharacterRuntime().setCharacterVisible(avatarVisible);
  }, [
    animationTime,
    applyBackgroundToCharacter,
    avatarVisible,
    characterTransform,
    selectedBackground,
    selectedPose.trigger,
  ]);

  const runCharacterInitialization = useCallback(
    async (requestId: number) => {
      const initialized = await getCharacterRuntime().runWhenReady(
        applyCurrentShareEditorCharacterState,
        { waitForAvatar: false, timeoutMs: 3000, forceReadyOnTimeout: true }
      );

      if (initRequestIdRef.current !== requestId) {
        return;
      }

      if (initialized) {
        setHasInitializedCharacter(true);
      }
    },
    [applyCurrentShareEditorCharacterState]
  );

  const restoreRunningResultDefaults = useCallback(async () => {
    if (hasRestoredDefaultsRef.current) {
      return;
    }

    if (restoreInFlightRef.current) {
      await restoreInFlightRef.current;
      return;
    }

    const restoreTask = (async () => {
      const restored = await getCharacterRuntime().runWhenReady(
        async () => {
          await applyDefaultCharacterVisualState();
          await getCharacterRuntime().stopCharacter();
        },
        { waitForAvatar: false, timeoutMs: 3000, forceReadyOnTimeout: true }
      );

      if (!restored) {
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
  }, [applyDefaultCharacterVisualState]);

  useEffect(() => {
    const wasCanSendMessage = previousCanSendMessageRef.current;
    previousCanSendMessageRef.current = canSendMessage;

    if (wasCanSendMessage && !canSendMessage) {
      console.warn('[useShareCharacterSync] Character message channel disconnected - waiting for recovery');
      initRequestIdRef.current += 1;
      isInitializingRef.current = false;
      setHasInitializedCharacter(false);
      setIsInitializing(true);
    }
  }, [canSendMessage]);

  useEffect(() => {
    if (
      !canSendMessage
      || !isInitialAvatarSynced
      || hasInitializedCharacter
      || isInitializingRef.current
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

        console.error('[useShareCharacterSync] Failed to initialize character:', error);
      })
      .finally(() => {
        if (initRequestIdRef.current !== requestId) {
          return;
        }

        isInitializingRef.current = false;
        setIsInitializing(false);
      });
  }, [
    canSendMessage,
    hasInitializedCharacter,
    isInitialAvatarSynced,
    runCharacterInitialization,
  ]);

  useEffect(() => {
    return () => {
      initRequestIdRef.current += 1;
      isInitializingRef.current = false;

      void restoreRunningResultDefaults().catch((error) => {
        console.warn('[useShareCharacterSync] Running result restore retry failed on unmount:', error);
      });
    };
  }, [restoreRunningResultDefaults]);

  const syncBackground = useCallback(async (background: BackgroundOption) => {
    if (!canSendMessage) {
      return;
    }

    try {
      await applyBackgroundToCharacter(background);
    } catch (error) {
      console.error('[useShareCharacterSync] Failed to change character background:', error);
    }
  }, [applyBackgroundToCharacter, canSendMessage]);

  const syncPose = useCallback(
    async (pose: PoseOption, nextAnimationTime?: number) => {
      if (!canSendMessage) {
        return;
      }

      try {
        await getCharacterRuntime().setPoseForSlider(toCharacterMotion(pose.trigger));

        if (typeof nextAnimationTime === 'number') {
          await getCharacterRuntime().setAnimationNormalizedTime(nextAnimationTime);
        }
      } catch (error) {
        console.error('[useShareCharacterSync] Failed to change pose:', error);
      }
    },
    [canSendMessage]
  );

  const syncCharacterPosition = useCallback((x: number, y: number) => {
    if (!canSendMessage) {
      return;
    }

    getCharacterRuntime().setCharacterPosition(x, 1 - y).catch((error) => {
      console.warn('[useShareCharacterSync] Position update failed:', error);
    });
  }, [canSendMessage]);

  const syncCharacterScale = useCallback((scale: number) => {
    if (!canSendMessage) {
      return;
    }

    getCharacterRuntime().setCharacterScale(scale).catch((error) => {
      console.warn('[useShareCharacterSync] Scale update failed:', error);
    });
  }, [canSendMessage]);

  const syncCharacterRotation = useCallback((rotation: number) => {
    if (!canSendMessage) {
      return;
    }

    getCharacterRuntime().setCharacterRotation(rotation).catch((error) => {
      console.warn('[useShareCharacterSync] Rotation update failed:', error);
    });
  }, [canSendMessage]);

  const syncCharacterVisibility = useCallback((visible: boolean) => {
    if (!canSendMessage) {
      return;
    }

    getCharacterRuntime().setCharacterVisible(visible).catch((error) => {
      console.error('[useShareCharacterSync] Failed to toggle avatar visibility:', error);
    });
  }, [canSendMessage]);

  const syncAnimationTime = useCallback((time: number) => {
    const now = Date.now();
    if (now - lastAnimationTimeCallRef.current < POSITION_UPDATE_INTERVAL_MS) {
      return;
    }

    lastAnimationTimeCallRef.current = now;

    if (!canSendMessage) {
      return;
    }

    getCharacterRuntime().setAnimationNormalizedTime(time).catch((error) => {
      console.warn('[useShareCharacterSync] Animation time update failed:', error);
    });
  }, [canSendMessage]);

  const syncCurrentEditorState = useCallback(async (): Promise<boolean> => {
    if (!canSendMessage) {
      return false;
    }

    try {
      return await getCharacterRuntime().runWhenReady(
        applyCurrentShareEditorCharacterState,
        { waitForAvatar: false, timeoutMs: 3000, forceReadyOnTimeout: true }
      );
    } catch (error) {
      console.error('[useShareCharacterSync] Failed to sync current editor state:', error);
      return false;
    }
  }, [applyCurrentShareEditorCharacterState, canSendMessage]);

  const resetShareEditorCharacterState = useCallback(async () => {
    if (!canSendMessage) {
      return;
    }

    try {
      await applyDefaultShareEditorCharacterState();
    } catch (error) {
      console.error('[useShareCharacterSync] Failed to reset character state:', error);
    }
  }, [applyDefaultShareEditorCharacterState, canSendMessage]);

  return {
    isLoading: isInitializing || !hasInitializedCharacter,
    isCharacterReady,
    handleCharacterReady,
    syncBackground,
    syncPose,
    syncCharacterPosition,
    syncCharacterScale,
    syncCharacterRotation,
    syncCharacterVisibility,
    syncAnimationTime,
    syncCurrentEditorState,
    resetShareEditorCharacterState,
    restoreRunningResultDefaults,
  };
};
