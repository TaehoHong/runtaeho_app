/**
 * Share Editor ViewModel
 * 공유 에디터 화면이 사용하는 상태와 액션을 조합한다.
 */

import { useCallback, useRef } from 'react';
import type { View } from 'react-native';
import type {
  BackgroundOption,
  CharacterTransform,
  ElementTransform,
  PoseOption,
  ShareResult,
  ShareRunningData,
  StatElementConfig,
  StatType,
} from '../models/types';
import type { ViewBounds } from '../services/shareService';
import type { CharacterReadyEvent } from '~/features/character/hooks/useCharacterBootstrap';
import { useShareCaptureActions } from './useShareCaptureActions';
import { useShareEditorState } from './useShareEditorState';
import { useShareCharacterSync } from './useShareCharacterSync';
import { hasRenderableRoute } from '../utils/routeLocations';

interface UseShareEditorProps {
  runningData: ShareRunningData;
}

interface ResetAllOptions {
  syncCharacter?: boolean;
}

interface UseShareEditorReturn {
  selectedBackground: BackgroundOption;
  selectedPose: PoseOption;
  statElements: StatElementConfig[];
  isLoading: boolean;
  isCapturing: boolean;
  isCharacterReady: boolean;
  characterTransform: CharacterTransform;
  avatarVisible: boolean;
  animationTime: number;
  canvasRef: React.RefObject<View | null>;
  setSelectedBackground: (background: BackgroundOption) => Promise<void>;
  setSelectedPose: (pose: PoseOption) => Promise<void>;
  updateStatTransform: (type: StatType, transform: ElementTransform) => void;
  toggleStatVisibility: (type: StatType) => void;
  toggleAvatarVisibility: () => void;
  shareResult: (
    exportStageRef: React.RefObject<View | null>,
    exportStageBounds?: ViewBounds
  ) => Promise<ShareResult>;
  resetAll: (options?: ResetAllOptions) => Promise<void>;
  restoreRunningResultDefaults: () => Promise<void>;
  handleCharacterReady: (event: CharacterReadyEvent) => void;
  updateCharacterPosition: (x: number, y: number) => void;
  updateCharacterScale: (scale: number) => void;
  updateCharacterRotation: (rotation: number) => void;
  setAnimationTime: (time: number) => void;
}

const waitForAnimationFrame = async (): Promise<void> => {
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });
};

export const useShareEditor = ({ runningData }: UseShareEditorProps): UseShareEditorReturn => {
  const canvasRef = useRef<View>(null);
  const includeMap = hasRenderableRoute(runningData.locations ?? []);
  const {
    selectedBackground,
    selectedPose,
    statElements,
    characterTransform,
    avatarVisible,
    animationTime,
    selectBackground,
    selectPose,
    updateStatTransform,
    toggleStatVisibility,
    toggleAvatarVisibility: toggleAvatarVisibilityState,
    updateCharacterPosition: updateCharacterPositionState,
    updateCharacterScale: updateCharacterScaleState,
    updateCharacterRotation: updateCharacterRotationState,
    setAnimationTime: setAnimationTimeState,
    resetState,
  } = useShareEditorState({ includeMap });
  const {
    isLoading,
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
  } = useShareCharacterSync({
    selectedBackground,
    selectedPose,
    characterTransform,
    avatarVisible,
    animationTime,
  });
  const {
    isCapturing,
    shareResult: captureAndShareResult,
  } = useShareCaptureActions({ runningData });

  const setSelectedBackground = useCallback(async (background: BackgroundOption) => {
    selectBackground(background);
    await syncBackground(background);
  }, [selectBackground, syncBackground]);

  const setSelectedPose = useCallback(async (pose: PoseOption) => {
    const poseChanged = selectedPose.id !== pose.id;
    const nextAnimationTime = selectPose(pose);

    await syncPose(
      pose,
      poseChanged ? nextAnimationTime : undefined
    );
  }, [selectPose, selectedPose.id, syncPose]);

  const updateCharacterPosition = useCallback((x: number, y: number) => {
    updateCharacterPositionState(x, y);
    syncCharacterPosition(x, y);
  }, [syncCharacterPosition, updateCharacterPositionState]);

  const updateCharacterScale = useCallback((scale: number) => {
    const nextScale = updateCharacterScaleState(scale);
    syncCharacterScale(nextScale);
  }, [syncCharacterScale, updateCharacterScaleState]);

  const updateCharacterRotation = useCallback((rotation: number) => {
    updateCharacterRotationState(rotation);
    syncCharacterRotation(rotation);
  }, [syncCharacterRotation, updateCharacterRotationState]);

  const toggleAvatarVisibility = useCallback(() => {
    const nextVisible = toggleAvatarVisibilityState();
    syncCharacterVisibility(nextVisible);
  }, [syncCharacterVisibility, toggleAvatarVisibilityState]);

  const setAnimationTime = useCallback((time: number) => {
    setAnimationTimeState(time);
    syncAnimationTime(time);
  }, [setAnimationTimeState, syncAnimationTime]);

  const shareResult = useCallback(async (
    exportStageRef: React.RefObject<View | null>,
    exportStageBounds?: ViewBounds
  ): Promise<ShareResult> => {
    const synced = await syncCurrentEditorState();

    if (!synced) {
      return {
        success: false,
        message: '캐릭터 상태를 공유 이미지에 반영하지 못했습니다.',
      };
    }

    await waitForAnimationFrame();

    return captureAndShareResult(exportStageRef, exportStageBounds);
  }, [captureAndShareResult, syncCurrentEditorState]);

  const resetAll = useCallback(async (options: ResetAllOptions = {}) => {
    const { syncCharacter = true } = options;
    resetState();

    if (!syncCharacter) {
      return;
    }

    await resetShareEditorCharacterState();
  }, [resetShareEditorCharacterState, resetState]);

  return {
    selectedBackground,
    selectedPose,
    statElements,
    isLoading,
    isCapturing,
    isCharacterReady,
    characterTransform,
    avatarVisible,
    animationTime,
    canvasRef,
    setSelectedBackground,
    setSelectedPose,
    updateStatTransform,
    toggleStatVisibility,
    toggleAvatarVisibility,
    shareResult,
    resetAll,
    restoreRunningResultDefaults,
    handleCharacterReady,
    updateCharacterPosition,
    updateCharacterScale,
    updateCharacterRotation,
    setAnimationTime,
  };
};

export default useShareEditor;
