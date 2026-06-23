import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { View } from 'react-native';
import type { BackgroundOption, PoseOption, ShareRunningData } from '~/features/share/models/types';
import { useShareEditor } from '~/features/share/viewmodels/useShareEditor';
import { useUnityStore } from '~/stores/unity/unityStore';

const mockCaptureAndShare = jest.fn();
const mockSetBackground = jest.fn();
const mockSetBackgroundColor = jest.fn();
const mockSetBackgroundFromPhoto = jest.fn();
const mockSetPoseForSlider = jest.fn();
const mockSetAnimationNormalizedTime = jest.fn();
const mockSetCharacterPosition = jest.fn();
const mockSetCharacterScale = jest.fn();
const mockSetCharacterRotation = jest.fn();
const mockSetCharacterVisible = jest.fn();
const mockStopCharacter = jest.fn();
const mockRunWhenReady = jest.fn();
const mockUnityServiceSetBackground = jest.fn();
const mockUnityServiceSetBackgroundColor = jest.fn();
const mockUnityServiceSetBackgroundFromPhoto = jest.fn();
const mockUnityServiceSetPoseForSlider = jest.fn();
const mockUnityServiceSetAnimationNormalizedTime = jest.fn();
const mockUnityServiceSetCharacterPosition = jest.fn();
const mockUnityServiceSetCharacterScale = jest.fn();
const mockUnityServiceSetCharacterRotation = jest.fn();
const mockUnityServiceSetCharacterVisible = jest.fn();
const mockUnityServiceStopCharacter = jest.fn();
const mockUnityServiceRunWhenReady = jest.fn();
const mockGetCharacterRuntime = jest.fn();
const mockGetConfiguredCharacterRuntimeKind = jest.fn();
const mockUseUnityBootstrap = jest.fn();
const mockStartUnity = jest.fn();

jest.mock('expo-file-system/legacy', () => ({
  readAsStringAsync: jest.fn().mockResolvedValue('photo-base64'),
  EncodingType: {
    Base64: 'base64',
  },
}));

jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn().mockResolvedValue({ uri: 'resized://photo' }),
  SaveFormat: {
    JPEG: 'jpeg',
    PNG: 'png',
  },
}));

jest.mock('~/features/share/services/shareService', () => ({
  captureAndShare: (...args: unknown[]) => mockCaptureAndShare(...args),
}));

jest.mock('~/features/unity/services/UnityService', () => ({
  unityService: {
    setBackground: (...args: unknown[]) => mockUnityServiceSetBackground(...args),
    setBackgroundColor: (...args: unknown[]) => mockUnityServiceSetBackgroundColor(...args),
    setBackgroundFromPhoto: (...args: unknown[]) => mockUnityServiceSetBackgroundFromPhoto(...args),
    setPoseForSlider: (...args: unknown[]) => mockUnityServiceSetPoseForSlider(...args),
    setAnimationNormalizedTime: (...args: unknown[]) => mockUnityServiceSetAnimationNormalizedTime(...args),
    setCharacterPosition: (...args: unknown[]) => mockUnityServiceSetCharacterPosition(...args),
    setCharacterScale: (...args: unknown[]) => mockUnityServiceSetCharacterScale(...args),
    setCharacterRotation: (...args: unknown[]) => mockUnityServiceSetCharacterRotation(...args),
    setCharacterVisible: (...args: unknown[]) => mockUnityServiceSetCharacterVisible(...args),
    stopCharacter: (...args: unknown[]) => mockUnityServiceStopCharacter(...args),
    runWhenReady: (...args: unknown[]) => mockUnityServiceRunWhenReady(...args),
  },
}));

jest.mock('~/features/character', () => ({
  getCharacterRuntime: (...args: unknown[]) => mockGetCharacterRuntime(...args),
  getConfiguredCharacterRuntimeKind: () => mockGetConfiguredCharacterRuntimeKind(),
}));

jest.mock('~/features/unity/hooks', () => ({
  useUnityBootstrap: (...args: unknown[]) => mockUseUnityBootstrap(...args),
}));

const createRunningData = (): ShareRunningData => ({
  distance: 3000,
  durationSec: 900,
  pace: '5:00',
  startTimestamp: '2026-02-24T00:00:00.000Z',
  earnedPoints: 30,
  locations: [],
});

describe('useShareEditor recovery', () => {
  const readinessState = {
    isReady: false,
    canSendMessage: false,
    isInitialAvatarSynced: false,
    handleUnityReady: jest.fn(),
    startUnity: mockStartUnity,
  };

  const customBackground: BackgroundOption = {
    id: 'bg_custom_color',
    name: '커스텀 컬러',
    source: '#112233',
    type: 'color',
  };

  const customPose: PoseOption = {
    id: 'jump',
    name: '점프',
    trigger: 'ATTACK',
    icon: 'flash-outline',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    act(() => {
      useUnityStore.getState().resetUnityState();
    });

    readinessState.isReady = false;
    readinessState.canSendMessage = false;
    readinessState.isInitialAvatarSynced = false;
    readinessState.handleUnityReady = jest.fn();
    mockGetConfiguredCharacterRuntimeKind.mockReturnValue('unity');

    mockCaptureAndShare.mockResolvedValue({ success: true });
    mockSetBackground.mockResolvedValue(undefined);
    mockSetBackgroundColor.mockResolvedValue(undefined);
    mockSetBackgroundFromPhoto.mockResolvedValue(undefined);
    mockSetPoseForSlider.mockResolvedValue(undefined);
    mockSetAnimationNormalizedTime.mockResolvedValue(undefined);
    mockSetCharacterPosition.mockResolvedValue(undefined);
    mockSetCharacterScale.mockResolvedValue(undefined);
    mockSetCharacterRotation.mockResolvedValue(undefined);
    mockSetCharacterVisible.mockResolvedValue(undefined);
    mockStopCharacter.mockResolvedValue(undefined);
    mockRunWhenReady.mockImplementation(async (task: () => void | Promise<void>) => {
      try {
        await task();
        return true;
      } catch {
        return false;
      }
    });
    mockUnityServiceSetBackground.mockResolvedValue(undefined);
    mockUnityServiceSetBackgroundColor.mockResolvedValue(undefined);
    mockUnityServiceSetBackgroundFromPhoto.mockResolvedValue(undefined);
    mockUnityServiceSetPoseForSlider.mockResolvedValue(undefined);
    mockUnityServiceSetAnimationNormalizedTime.mockResolvedValue(undefined);
    mockUnityServiceSetCharacterPosition.mockResolvedValue(undefined);
    mockUnityServiceSetCharacterScale.mockResolvedValue(undefined);
    mockUnityServiceSetCharacterRotation.mockResolvedValue(undefined);
    mockUnityServiceSetCharacterVisible.mockResolvedValue(undefined);
    mockUnityServiceStopCharacter.mockResolvedValue(undefined);
    mockUnityServiceRunWhenReady.mockImplementation(async (task: () => void | Promise<void>) => {
      try {
        await task();
        return true;
      } catch {
        return false;
      }
    });
    mockGetCharacterRuntime.mockReturnValue({
      setBackground: (...args: unknown[]) => mockSetBackground(...args),
      setBackgroundColor: (...args: unknown[]) => mockSetBackgroundColor(...args),
      setBackgroundFromPhoto: (...args: unknown[]) => mockSetBackgroundFromPhoto(...args),
      setPoseForSlider: (...args: unknown[]) => mockSetPoseForSlider(...args),
      setAnimationNormalizedTime: (...args: unknown[]) => mockSetAnimationNormalizedTime(...args),
      setCharacterPosition: (...args: unknown[]) => mockSetCharacterPosition(...args),
      setCharacterScale: (...args: unknown[]) => mockSetCharacterScale(...args),
      setCharacterRotation: (...args: unknown[]) => mockSetCharacterRotation(...args),
      setCharacterVisible: (...args: unknown[]) => mockSetCharacterVisible(...args),
      stopCharacter: (...args: unknown[]) => mockStopCharacter(...args),
      runWhenReady: (...args: unknown[]) => mockRunWhenReady(...args),
    });

    mockUseUnityBootstrap.mockImplementation(() => ({
      ...readinessState,
    }));
  });

  afterEach(() => {
    act(() => {
      useUnityStore.getState().resetUnityState();
    });
  });

  it('replays the latest live Unity state when canSendMessage recovers', async () => {
    const { result, rerender } = renderHook(() =>
      useShareEditor({ runningData: createRunningData() })
    );

    expect(mockStartUnity).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.setSelectedBackground(customBackground);
      await result.current.setSelectedPose(customPose);
    });
    act(() => {
      result.current.setAnimationTime(0.45);
      result.current.updateCharacterPosition(0.7, 0.8);
      result.current.updateCharacterScale(1.8);
      result.current.updateCharacterRotation(30);
    });

    expect(mockSetBackgroundColor).not.toHaveBeenCalled();
    expect(mockSetPoseForSlider).not.toHaveBeenCalled();
    expect(mockSetAnimationNormalizedTime).not.toHaveBeenCalled();
    expect(mockSetCharacterPosition).not.toHaveBeenCalled();
    expect(mockSetCharacterScale).not.toHaveBeenCalled();
    expect(mockSetCharacterRotation).not.toHaveBeenCalled();

    act(() => {
      readinessState.isReady = true;
      readinessState.canSendMessage = true;
      readinessState.isInitialAvatarSynced = true;
    });
    rerender(undefined);

    await waitFor(() => {
      expect(mockRunWhenReady).toHaveBeenCalledTimes(1);
    });
    expect(mockSetBackgroundColor).toHaveBeenCalledWith('#112233');
    expect(mockSetPoseForSlider).toHaveBeenCalledWith('ATTACK');
    expect(mockSetAnimationNormalizedTime).toHaveBeenCalledWith(0.45);
    const lastPositionCall = mockSetCharacterPosition.mock.calls.at(-1);
    expect(lastPositionCall?.[0]).toBeCloseTo(0.7);
    expect(lastPositionCall?.[1]).toBeCloseTo(0.2);
    expect(mockSetCharacterScale).toHaveBeenCalledWith(1.8);
    expect(mockSetCharacterRotation).toHaveBeenCalledWith(30);
    expect(mockSetCharacterVisible).toHaveBeenCalledWith(true);
    expect(mockUnityServiceRunWhenReady).not.toHaveBeenCalled();
    expect(mockUnityServiceSetBackgroundColor).not.toHaveBeenCalled();
  });

  it('updates the live Unity scene immediately while connected', async () => {
    readinessState.isReady = true;
    readinessState.canSendMessage = true;
    readinessState.isInitialAvatarSynced = true;

    const { result } = renderHook(() =>
      useShareEditor({ runningData: createRunningData() })
    );

    await waitFor(() => {
      expect(mockRunWhenReady).toHaveBeenCalledTimes(1);
    });

    mockSetBackgroundColor.mockClear();
    mockSetPoseForSlider.mockClear();
    mockSetAnimationNormalizedTime.mockClear();
    mockSetCharacterPosition.mockClear();
    mockSetCharacterScale.mockClear();
    mockSetCharacterRotation.mockClear();
    mockSetCharacterVisible.mockClear();

    await act(async () => {
      await result.current.setSelectedBackground(customBackground);
      await result.current.setSelectedPose(customPose);
    });
    act(() => {
      result.current.setAnimationTime(0.6);
      result.current.updateCharacterPosition(0.65, 0.75);
      result.current.updateCharacterScale(1.4);
      result.current.updateCharacterRotation(45);
      result.current.toggleAvatarVisibility();
    });

    await waitFor(() => {
      expect(result.current.avatarVisible).toBe(false);
    });

    act(() => {
      result.current.toggleAvatarVisibility();
    });

    expect(mockSetBackgroundColor).toHaveBeenCalledWith('#112233');
    expect(mockSetPoseForSlider).toHaveBeenCalledWith('ATTACK');
    await waitFor(() => {
      expect(mockSetAnimationNormalizedTime).toHaveBeenCalledWith(0.6);
    });
    const lastPositionCall = mockSetCharacterPosition.mock.calls.at(-1);
    expect(lastPositionCall?.[0]).toBeCloseTo(0.65);
    expect(lastPositionCall?.[1]).toBeCloseTo(0.25);
    expect(mockSetCharacterScale).toHaveBeenCalledWith(1.4);
    expect(mockSetCharacterRotation).toHaveBeenCalledWith(45);
    expect(mockSetCharacterVisible).toHaveBeenNthCalledWith(1, false);
    expect(mockSetCharacterVisible).toHaveBeenNthCalledWith(2, true);
  });

  it('keeps the editor ready during share viewport drift and returns to loading on real detach', async () => {
    readinessState.isReady = true;
    readinessState.canSendMessage = true;
    readinessState.isInitialAvatarSynced = true;

    const shareFrame = { x: 16, y: 148, width: 398, height: 497.66668701171875 };
    const { result, unmount } = renderHook(() =>
      useShareEditor({ runningData: createRunningData() })
    );

    act(() => {
      useUnityStore.getState().setSurfaceVisible(true);
      useUnityStore.getState().setActiveViewport({
        owner: 'share',
        frame: shareFrame,
        borderRadius: 16,
      });
      useUnityStore.getState().setRenderedViewport({
        owner: 'share',
        frame: shareFrame,
      });
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    act(() => {
      useUnityStore.getState().setActiveViewport({
        owner: 'share',
        frame: {
          ...shareFrame,
          y: shareFrame.y - 120,
        },
        borderRadius: 16,
      });
    });

    expect(result.current.isLoading).toBe(false);

    act(() => {
      useUnityStore.getState().clearActiveViewport('share');
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(true);
    });

    await act(async () => {
      unmount();
      await Promise.resolve();
    });
  });

  it('does not wait for a native Unity rendered viewport when JS Skia runtime is configured', async () => {
    mockGetConfiguredCharacterRuntimeKind.mockReturnValue('js-skia');
    readinessState.isReady = true;
    readinessState.canSendMessage = true;
    readinessState.isInitialAvatarSynced = true;

    const { result } = renderHook(() =>
      useShareEditor({ runningData: createRunningData() })
    );

    await waitFor(() => {
      expect(mockRunWhenReady).toHaveBeenCalledTimes(1);
    });

    expect(useUnityStore.getState().renderedViewport).toBeNull();
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
  });

  it('flushes the latest editor runtime state before capture', async () => {
    readinessState.isReady = true;
    readinessState.canSendMessage = true;
    readinessState.isInitialAvatarSynced = true;
    let now = 1000;
    const dateNowSpy = jest.spyOn(Date, 'now').mockImplementation(() => now);
    const exportStageRef = { current: {} as View };

    try {
      const { result } = renderHook(() =>
        useShareEditor({ runningData: createRunningData() })
      );

      await waitFor(() => {
        expect(mockRunWhenReady).toHaveBeenCalledTimes(1);
      });

      act(() => {
        result.current.setAnimationTime(0.1);
        now = 1005;
        result.current.setAnimationTime(0.9);
        result.current.updateCharacterPosition(0.62, 0.72);
        result.current.updateCharacterScale(1.7);
        result.current.updateCharacterRotation(25);
      });

      mockRunWhenReady.mockClear();
      mockSetAnimationNormalizedTime.mockClear();
      mockSetCharacterPosition.mockClear();
      mockSetCharacterScale.mockClear();
      mockSetCharacterRotation.mockClear();
      mockCaptureAndShare.mockClear();

      await act(async () => {
        await result.current.shareResult(exportStageRef);
      });

      expect(mockRunWhenReady).toHaveBeenCalledTimes(1);
      expect(mockSetAnimationNormalizedTime).toHaveBeenCalledWith(0.9);
      const exportPositionCall = mockSetCharacterPosition.mock.calls.at(-1);
      expect(exportPositionCall?.[0]).toBeCloseTo(0.62);
      expect(exportPositionCall?.[1]).toBeCloseTo(0.28);
      expect(mockSetCharacterScale).toHaveBeenCalledWith(1.7);
      expect(mockSetCharacterRotation).toHaveBeenCalledWith(25);
      expect(mockCaptureAndShare).toHaveBeenCalledTimes(1);

      const flushCallOrder = mockSetAnimationNormalizedTime.mock.invocationCallOrder[0] ?? 0;
      const captureCallOrder = mockCaptureAndShare.mock.invocationCallOrder[0] ?? 0;
      expect(flushCallOrder).toBeGreaterThan(0);
      expect(captureCallOrder).toBeGreaterThan(flushCallOrder);
    } finally {
      dateNowSpy.mockRestore();
    }
  });

  it('waits one animation frame after the pre-capture runtime flush before capturing', async () => {
    readinessState.isReady = true;
    readinessState.canSendMessage = true;
    readinessState.isInitialAvatarSynced = true;
    const exportStageRef = { current: {} as View };
    const animationFrameCallbacks: ((time: number) => void)[] = [];
    const requestAnimationFrameSpy = jest
      .spyOn(global, 'requestAnimationFrame')
      .mockImplementation((callback: (time: number) => void) => {
        animationFrameCallbacks.push(callback);
        return animationFrameCallbacks.length;
      });

    try {
      const { result } = renderHook(() =>
        useShareEditor({ runningData: createRunningData() })
      );

      await waitFor(() => {
        expect(mockRunWhenReady).toHaveBeenCalledTimes(1);
      });

      mockRunWhenReady.mockClear();
      mockCaptureAndShare.mockClear();

      let sharePromise: Promise<unknown> | null = null;
      act(() => {
        sharePromise = result.current.shareResult(exportStageRef);
      });

      await waitFor(() => {
        expect(mockRunWhenReady).toHaveBeenCalledTimes(1);
        expect(mockCaptureAndShare).not.toHaveBeenCalled();
        expect(animationFrameCallbacks).toHaveLength(1);
      });

      act(() => {
        animationFrameCallbacks.shift()?.(16);
      });

      await act(async () => {
        await sharePromise;
      });

      expect(mockCaptureAndShare).toHaveBeenCalledTimes(1);
    } finally {
      requestAnimationFrameSpy.mockRestore();
    }
  });

  it('restores running result defaults once even if requested repeatedly', async () => {
    readinessState.isReady = true;
    readinessState.canSendMessage = true;
    readinessState.isInitialAvatarSynced = true;

    const { result } = renderHook(() =>
      useShareEditor({ runningData: createRunningData() })
    );

    await waitFor(() => {
      expect(mockRunWhenReady).toHaveBeenCalledTimes(1);
    });

    mockRunWhenReady.mockClear();
    mockSetBackground.mockClear();
    mockSetPoseForSlider.mockClear();
    mockSetAnimationNormalizedTime.mockClear();
    mockSetCharacterVisible.mockClear();
    mockSetCharacterScale.mockClear();
    mockSetCharacterRotation.mockClear();
    mockSetCharacterPosition.mockClear();
    mockStopCharacter.mockClear();

    await act(async () => {
      await Promise.all([
        result.current.restoreRunningResultDefaults(),
        result.current.restoreRunningResultDefaults(),
      ]);
    });

    expect(mockRunWhenReady).toHaveBeenCalledTimes(1);
    expect(mockSetBackground).toHaveBeenCalledTimes(1);
    expect(mockSetBackground).toHaveBeenCalledWith('river');
    expect(mockSetPoseForSlider).not.toHaveBeenCalled();
    expect(mockSetAnimationNormalizedTime).not.toHaveBeenCalled();
    expect(mockSetCharacterPosition).toHaveBeenCalledTimes(1);
    const restorePositionCall = mockSetCharacterPosition.mock.calls.at(-1);
    expect(restorePositionCall?.[0]).toBeCloseTo(0.5);
    expect(restorePositionCall?.[1]).toBeCloseTo(0.1);
    expect(mockSetCharacterScale).toHaveBeenCalledTimes(1);
    expect(mockSetCharacterScale).toHaveBeenCalledWith(1);
    expect(mockSetCharacterRotation).toHaveBeenCalledTimes(1);
    expect(mockSetCharacterRotation).toHaveBeenCalledWith(0);
    expect(mockSetCharacterVisible).toHaveBeenCalledTimes(1);
    expect(mockSetCharacterVisible).toHaveBeenCalledWith(true);
    expect(mockStopCharacter).toHaveBeenCalledTimes(1);
  });

  it('replays the running result defaults after resetAll', async () => {
    readinessState.isReady = true;
    readinessState.canSendMessage = true;
    readinessState.isInitialAvatarSynced = true;

    const { result } = renderHook(() =>
      useShareEditor({ runningData: createRunningData() })
    );

    await waitFor(() => {
      expect(mockRunWhenReady).toHaveBeenCalledTimes(1);
    });

    mockRunWhenReady.mockClear();
    mockSetBackground.mockClear();
    mockSetPoseForSlider.mockClear();
    mockSetAnimationNormalizedTime.mockClear();
    mockSetCharacterPosition.mockClear();
    mockSetCharacterScale.mockClear();
    mockSetCharacterRotation.mockClear();
    mockSetCharacterVisible.mockClear();
    mockStopCharacter.mockClear();

    await act(async () => {
      await result.current.resetAll();
    });

    expect(mockSetBackground).toHaveBeenCalledWith('river');
    expect(mockSetPoseForSlider).toHaveBeenCalledWith('IDLE');
    expect(mockSetAnimationNormalizedTime).toHaveBeenCalledWith(0);

    mockRunWhenReady.mockClear();
    mockSetBackground.mockClear();
    mockSetPoseForSlider.mockClear();
    mockSetAnimationNormalizedTime.mockClear();
    mockSetCharacterPosition.mockClear();
    mockSetCharacterScale.mockClear();
    mockSetCharacterRotation.mockClear();
    mockSetCharacterVisible.mockClear();
    mockStopCharacter.mockClear();

    await act(async () => {
      await result.current.restoreRunningResultDefaults();
    });

    expect(mockRunWhenReady).toHaveBeenCalledTimes(1);
    expect(mockSetBackground).toHaveBeenCalledWith('river');
    expect(mockSetPoseForSlider).not.toHaveBeenCalled();
    expect(mockSetAnimationNormalizedTime).not.toHaveBeenCalled();
    const replayPositionCall = mockSetCharacterPosition.mock.calls.at(-1);
    expect(replayPositionCall?.[0]).toBeCloseTo(0.5);
    expect(replayPositionCall?.[1]).toBeCloseTo(0.1);
    expect(mockSetCharacterScale).toHaveBeenCalledWith(1);
    expect(mockSetCharacterRotation).toHaveBeenCalledWith(0);
    expect(mockSetCharacterVisible).toHaveBeenCalledWith(true);
    expect(mockStopCharacter).toHaveBeenCalledTimes(1);
  });

  it('rejects when the running result default replay fails', async () => {
    readinessState.isReady = true;
    readinessState.canSendMessage = true;
    readinessState.isInitialAvatarSynced = true;
    mockSetBackground.mockRejectedValue(new Error('background restore failed'));

    const { result } = renderHook(() =>
      useShareEditor({ runningData: createRunningData() })
    );

    await waitFor(() => {
      expect(mockRunWhenReady).toHaveBeenCalledTimes(1);
    });

    mockRunWhenReady.mockClear();
    mockSetBackground.mockClear();
    mockSetPoseForSlider.mockClear();
    mockSetAnimationNormalizedTime.mockClear();
    mockSetCharacterPosition.mockClear();
    mockSetCharacterScale.mockClear();
    mockSetCharacterRotation.mockClear();
    mockSetCharacterVisible.mockClear();
    mockStopCharacter.mockClear();

    await expect(
      act(async () => {
        await result.current.restoreRunningResultDefaults();
      })
    ).rejects.toThrow('Failed to restore running result defaults');

    expect(mockRunWhenReady).toHaveBeenCalledTimes(1);
    expect(mockSetBackground).toHaveBeenCalledTimes(1);
    expect(mockSetPoseForSlider).not.toHaveBeenCalled();
    expect(mockSetAnimationNormalizedTime).not.toHaveBeenCalled();
    expect(mockSetCharacterPosition).not.toHaveBeenCalled();
    expect(mockSetCharacterScale).not.toHaveBeenCalled();
    expect(mockSetCharacterRotation).not.toHaveBeenCalled();
    expect(mockSetCharacterVisible).not.toHaveBeenCalled();
    expect(mockStopCharacter).not.toHaveBeenCalled();
  });
});
