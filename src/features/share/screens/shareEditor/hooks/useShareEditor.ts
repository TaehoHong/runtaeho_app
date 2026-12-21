/**
 * Share Editor ViewModel
 * 공유 에디터 화면이 사용하는 상태와 액션을 조합한다.
 */

import { useCallback, useMemo, useRef } from 'react';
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
} from '../../../models/types';
import type { ViewBounds } from '../../../services/shareService';
import type { CharacterReadyEvent } from '~/stores/character/characterStore';
import { useShareCaptureActions } from './useShareCaptureActions';
import { useShareEditorState } from './useShareEditorState';
import { useShareCharacterSync } from './useShareCharacterSync';
import { hasRenderableRoute } from '../../../utils/routeLocations';

interface UseShareEditorProps {
  runningData: ShareRunningData;
}

interface ResetAllOptions {
  syncCharacter?: boolean;
  isCurrent?: () => boolean;
}

interface UseShareEditorReturn {
  selectedBackground: BackgroundOption;
  selectedPose: PoseOption;
  statElements: StatElementConfig[];
  isLoading: boolean;
  isCharacterReady: boolean;
  characterTransform: CharacterTransform;
  avatarVisible: boolean;
  animationTime: number;
  canvasRef: React.RefObject<View | null>;
  setSelectedBackground: (background: BackgroundOption) => Promise<void>;
  setSelectedPose: (pose: PoseOption) => Promise<void>;
  updateStatTransform: (type: StatType, transform: ElementTransform) => void;
  updateStatColor: (type: StatType, color: string) => void;
  toggleStatVisibility: (type: StatType) => void;
  toggleAvatarVisibility: () => void;
  shareResult: (
    exportStageRef: React.RefObject<View | null>,
    exportStageBounds?: ViewBounds,
    isCurrent?: () => boolean,
  ) => Promise<ShareResult>;
  resetAll: (options?: ResetAllOptions) => Promise<void>;
  restoreRunningResultDefaults: (isCurrent?: () => boolean) => Promise<void>;
  prepareSceneForCapture: (isCurrent: () => boolean) => Promise<void>;
  handleCharacterReady: (event: CharacterReadyEvent) => void;
  updateCharacterPosition: (x: number, y: number) => void;
  updateCharacterScale: (scale: number) => void;
  updateCharacterRotation: (rotation: number) => void;
  setAnimationTime: (time: number) => void;
}

export const useShareEditor = ({ runningData }: UseShareEditorProps): UseShareEditorReturn => {
  const canvasRef = useRef<View>(null);
  const includeMap = useMemo(
    () => hasRenderableRoute(runningData.locations ?? []),
    [runningData.locations],
  );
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
    updateStatColor,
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
    resetShareEditorCharacterState,
    restoreRunningResultDefaults,
    prepareSceneForCapture,
  } = useShareCharacterSync({
    selectedBackground,
    selectBackground,
    selectedPose,
    characterTransform,
    avatarVisible,
    animationTime,
  });
  const { shareResult } = useShareCaptureActions({
    runningData,
    distanceVisible: statElements.some((stat) => stat.type === 'distance' && stat.visible),
  });

  const setSelectedBackground = useCallback(
    async (background: BackgroundOption) => {
      selectBackground(background);
      await syncBackground(background);
    },
    [selectBackground, syncBackground],
  );

  const setSelectedPose = useCallback(
    async (pose: PoseOption) => {
      const nextAnimationTime = selectPose(pose);
      await syncPose(pose, nextAnimationTime);
    },
    [selectPose, syncPose],
  );

  const updateCharacterPosition = useCallback(
    (x: number, y: number) => {
      updateCharacterPositionState(x, y);
      syncCharacterPosition(x, y);
    },
    [syncCharacterPosition, updateCharacterPositionState],
  );

  const updateCharacterScale = useCallback(
    (scale: number) => {
      const nextScale = updateCharacterScaleState(scale);
      syncCharacterScale(nextScale);
    },
    [syncCharacterScale, updateCharacterScaleState],
  );

  const updateCharacterRotation = useCallback(
    (rotation: number) => {
      updateCharacterRotationState(rotation);
      syncCharacterRotation(rotation);
    },
    [syncCharacterRotation, updateCharacterRotationState],
  );

  const toggleAvatarVisibility = useCallback(() => {
    const nextVisible = toggleAvatarVisibilityState();
    syncCharacterVisibility(nextVisible);
  }, [syncCharacterVisibility, toggleAvatarVisibilityState]);

  const setAnimationTime = useCallback(
    (time: number) => {
      setAnimationTimeState(time);
      syncAnimationTime(time);
    },
    [setAnimationTimeState, syncAnimationTime],
  );

  const resetAll = useCallback(
    async (options: ResetAllOptions = {}) => {
      const { syncCharacter = true } = options;
      resetState();

      if (!syncCharacter) {
        return;
      }

      await resetShareEditorCharacterState(options.isCurrent);
    },
    [resetShareEditorCharacterState, resetState],
  );

  return {
    selectedBackground,
    selectedPose,
    statElements,
    isLoading,
    isCharacterReady,
    characterTransform,
    avatarVisible,
    animationTime,
    canvasRef,
    setSelectedBackground,
    setSelectedPose,
    updateStatTransform,
    updateStatColor,
    toggleStatVisibility,
    toggleAvatarVisibility,
    shareResult,
    resetAll,
    restoreRunningResultDefaults,
    prepareSceneForCapture,
    handleCharacterReady,
    updateCharacterPosition,
    updateCharacterScale,
    updateCharacterRotation,
    setAnimationTime,
  };
};

export default useShareEditor;
