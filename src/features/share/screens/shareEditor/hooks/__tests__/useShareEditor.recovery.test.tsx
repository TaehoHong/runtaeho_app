import { manipulateAsync } from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { Alert, type View } from 'react-native';
import { getSpumSceneFrame } from '~/features/character/skia/spumSprites';
import { CANVAS_SIZE } from '~/features/share/constants/shareOptions';
import type { BackgroundOption, PoseOption, ShareRunningData } from '~/features/share/models/types';
import { useShareEditor } from '~/features/share/screens/shareEditor/hooks/useShareEditor';
import { useCharacterStore } from '~/stores/character/characterStore';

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
const mockUseCharacterBootstrap = jest.fn();
const mockStartCharacter = jest.fn();

jest.mock('expo-file-system/legacy', () => ({
  readAsStringAsync: jest.fn().mockResolvedValue('photo-base64'),
  deleteAsync: jest.fn().mockResolvedValue(undefined),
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

jest.mock('~/features/character/session/services/CharacterService', () => ({
  characterService: {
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
  },
}));

jest.mock('~/features/character/session/hooks', () => ({
  useCharacterBootstrap: (...args: unknown[]) => mockUseCharacterBootstrap(...args),
}));

const createRunningData = (): ShareRunningData => ({
  distance: 3000,
  durationSec: 900,
  pace: '5\'00"/km',
  startTimestamp: '2026-02-24T00:00:00.000Z',
  earnedPoints: 30,
  locations: [],
});

describe('useShareEditor recovery', () => {
  const readinessState = {
    isReady: false,
    canSendMessage: false,
    isInitialAvatarSynced: false,
    handleCharacterReady: jest.fn(),
    startCharacter: mockStartCharacter,
  };

  const customBackground: BackgroundOption = {
    id: 'bg_custom_color',
    name: '커스텀 컬러',
    source: '#112233',
    type: 'color',
  };

  const photo = (id: string): BackgroundOption => ({
    id,
    name: id,
    type: 'photo',
    photoUri: `file://${id}.jpg`,
    source: `file://${id}.jpg`,
  });

  const customPose: PoseOption = {
    id: 'jump',
    name: '점프',
    trigger: 'ATTACK',
    icon: 'flash-outline',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    act(() => {
      useCharacterStore.getState().resetCharacterState();
    });

    readinessState.isReady = false;
    readinessState.canSendMessage = false;
    readinessState.isInitialAvatarSynced = false;
    readinessState.handleCharacterReady = jest.fn();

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

    mockUseCharacterBootstrap.mockImplementation(() => ({
      ...readinessState,
    }));
  });

  afterEach(() => {
    act(() => {
      useCharacterStore.getState().resetCharacterState();
    });
  });

  it('shares the distance only while visible and only calls a local same-day run today', async () => {
    const stage = { current: {} as View };
    const data = { ...createRunningData(), startTimestamp: new Date().toISOString() };
    const { result, rerender } = renderHook(
      (runningData: ShareRunningData) => useShareEditor({ runningData }),
      { initialProps: data },
    );
    await result.current.shareResult(stage);
    expect(mockCaptureAndShare.mock.calls.at(-1)?.[2]).toBe(
      '오늘 3.00 km 달렸어요! #RunTaeho #러닝\nhttps://dev-api-run-taeho.com/i',
    );
    rerender({ ...data, startTimestamp: '2020-01-01T00:00:00Z' });
    await result.current.shareResult(stage);
    expect(mockCaptureAndShare.mock.calls.at(-1)?.[2]).toBe(
      '3.00 km 달렸어요! #RunTaeho #러닝\nhttps://dev-api-run-taeho.com/i',
    );
    act(() => result.current.toggleStatVisibility('distance'));
    await result.current.shareResult(stage);
    expect(mockCaptureAndShare.mock.calls.at(-1)?.[2]).toBe(
      '#RunTaeho #러닝\nhttps://dev-api-run-taeho.com/i',
    );
  });

  it('replays the latest live Character state when canSendMessage recovers', async () => {
    const { result, rerender } = renderHook(() =>
      useShareEditor({ runningData: createRunningData() }),
    );

    expect(mockStartCharacter).toHaveBeenCalledTimes(1);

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
    expect(lastPositionCall?.[0]).toBeCloseTo(0.66);
    expect(lastPositionCall?.[1]).toBeCloseTo(0.2);
    expect(mockSetCharacterScale).toHaveBeenCalledWith(1.8);
    expect(mockSetCharacterRotation).toHaveBeenCalledWith(30);
    expect(mockSetCharacterVisible).toHaveBeenCalledWith(true);
  });

  it('shows the final slider value before capture even after two inputs 8ms apart', async () => {
    readinessState.canSendMessage = true;
    readinessState.isInitialAvatarSynced = true;
    const { result } = renderHook(() => useShareEditor({ runningData: createRunningData() }));
    await waitFor(() => expect(mockSetCharacterVisible).toHaveBeenCalledWith(true));
    jest.useFakeTimers();
    try {
      act(() => {
        result.current.setAnimationTime(0.2);
        jest.advanceTimersByTime(8);
        result.current.setAnimationTime(0.7);
        jest.advanceTimersByTime(32);
      });
      expect(mockSetAnimationNormalizedTime).toHaveBeenLastCalledWith(0.7);
      await act(async () => result.current.prepareSceneForCapture(() => true));
      expect(mockSetAnimationNormalizedTime).toHaveBeenLastCalledWith(0.7);
    } finally {
      jest.useRealTimers();
    }
  });

  it('updates the live Character scene immediately while connected', async () => {
    readinessState.isReady = true;
    readinessState.canSendMessage = true;
    readinessState.isInitialAvatarSynced = true;

    const { result } = renderHook(() => useShareEditor({ runningData: createRunningData() }));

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
    expect(lastPositionCall?.[0]).toBeCloseTo(0.62);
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
      useShareEditor({ runningData: createRunningData() }),
    );

    act(() => {
      useCharacterStore.getState().setSurfaceVisible(true);
      useCharacterStore.getState().setActiveViewport({
        owner: 'share',
        frame: shareFrame,
        borderRadius: 16,
      });
      useCharacterStore.getState().setRenderedViewport({
        owner: 'share',
        frame: shareFrame,
      });
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    act(() => {
      useCharacterStore.getState().setActiveViewport({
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
      useCharacterStore.getState().clearActiveViewport('share');
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(true);
    });

    await act(async () => {
      unmount();
      await Promise.resolve();
    });
  });

  it('restores running result defaults once even if requested repeatedly', async () => {
    readinessState.isReady = true;
    readinessState.canSendMessage = true;
    readinessState.isInitialAvatarSynced = true;

    const { result } = renderHook(() => useShareEditor({ runningData: createRunningData() }));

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
    expect(mockSetBackground).toHaveBeenCalledWith('apricot');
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

  it('keeps independent text colors through edits until reset', async () => {
    const { result } = renderHook(() => useShareEditor({ runningData: createRunningData() }));
    act(() => {
      result.current.updateStatColor('distance', '#182C5A');
      result.current.updateStatColor('pace', '#FFED86');
      result.current.toggleStatVisibility('pace');
      result.current.updateStatTransform('distance', { x: 14, y: 32, scale: 2 });
    });
    const color = (type: string) =>
      result.current.statElements.find((stat) => stat.type === type)?.color;
    expect(color('distance')).toBe('#182C5A');
    expect(color('pace')).toBe('#FFED86');
    expect(color('time')).toBeUndefined();
    await act(async () => {
      await result.current.resetAll({ syncCharacter: false });
    });
    expect(color('pace')).toBeUndefined();
    expect(color('distance')).toBeUndefined();
  });

  it('replays the running result defaults after resetAll', async () => {
    readinessState.isReady = true;
    readinessState.canSendMessage = true;
    readinessState.isInitialAvatarSynced = true;

    const { result } = renderHook(() => useShareEditor({ runningData: createRunningData() }));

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

    expect(mockSetBackground).toHaveBeenCalledWith('apricot');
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
    expect(mockSetBackground).toHaveBeenCalledWith('apricot');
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

    const { result } = renderHook(() => useShareEditor({ runningData: createRunningData() }));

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
      }),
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

  it('keeps the selected frame when the same pose is pressed again', async () => {
    readinessState.canSendMessage = true;
    const { result } = renderHook(() => useShareEditor({ runningData: createRunningData() }));
    await act(async () => result.current.setSelectedPose(customPose));
    act(() => result.current.setAnimationTime(0.35));
    mockSetAnimationNormalizedTime.mockClear();
    await act(async () => result.current.setSelectedPose(customPose));
    expect(mockSetAnimationNormalizedTime).toHaveBeenLastCalledWith(0.35);
    await act(async () => result.current.prepareSceneForCapture(() => true));
    expect(mockSetAnimationNormalizedTime).toHaveBeenLastCalledWith(0.35);
  });

  it.each([0, 0.5, 1])('aligns the preview and export with the gesture at x=%s', async (x) => {
    readinessState.canSendMessage = true;
    const { result } = renderHook(() => useShareEditor({ runningData: createRunningData() }));
    const { width, height } = CANVAS_SIZE;
    const scene = getSpumSceneFrame(width, height);
    act(() => result.current.updateCharacterPosition(x, 0.75));
    await act(async () => result.current.prepareSceneForCapture(() => true));
    expect(mockSetCharacterPosition).toHaveBeenCalledTimes(2);
    for (const [sceneX, sceneY] of mockSetCharacterPosition.mock.calls) {
      expect(scene.x + sceneX * scene.side).toBeCloseTo(x * width);
      expect(sceneY).toBeCloseTo(0.25);
    }
  });

  it('restores the last usable photo and reports a failed selection once', async () => {
    readinessState.canSendMessage = true;
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    try {
      const { result } = renderHook(() => useShareEditor({ runningData: createRunningData() }));
      await act(async () => result.current.setSelectedBackground(photo('A')));
      jest.mocked(manipulateAsync).mockRejectedValueOnce(new Error('unreadable'));
      await act(async () => result.current.setSelectedBackground(photo('B')));
      expect(result.current.selectedBackground).toEqual(photo('A'));
      expect(alert).toHaveBeenCalledTimes(1);
      expect(alert).toHaveBeenCalledWith('오류', '사진을 불러오는 중 오류가 발생했습니다.');
      await act(async () => result.current.prepareSceneForCapture(() => true));
      expect(manipulateAsync).toHaveBeenCalledTimes(2);
      expect(mockSetBackgroundFromPhoto).toHaveBeenLastCalledWith('photo-base64');
    } finally {
      alert.mockRestore();
    }
  });

  it('rejects capture if a photo selected in the same render fails to load', async () => {
    readinessState.canSendMessage = true;
    const { result } = renderHook(() => useShareEditor({ runningData: createRunningData() }));
    await act(async () => result.current.setSelectedBackground(photo('A')));
    mockSetBackgroundFromPhoto.mockClear();
    jest.mocked(manipulateAsync).mockRejectedValueOnce(new Error('unreadable'));

    await act(async () => {
      const changing = result.current.setSelectedBackground(photo('B'));
      await expect(result.current.prepareSceneForCapture(() => true)).rejects.toThrow('unreadable');
      await changing;
    });
    expect(result.current.selectedBackground).toEqual(photo('A'));
    expect(mockSetBackgroundFromPhoto).not.toHaveBeenCalled();
  });

  it('does not replay a resized photo after a newer color selection or result restore', async () => {
    readinessState.canSendMessage = true;
    readinessState.isInitialAvatarSynced = true;
    readinessState.isReady = true;
    const { result, unmount } = renderHook(() =>
      useShareEditor({ runningData: createRunningData() }),
    );
    await waitFor(() => expect(mockSetCharacterVisible).toHaveBeenCalled());
    let resolve!: (value: Awaited<ReturnType<typeof manipulateAsync>>) => void;
    jest.mocked(manipulateAsync).mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.setSelectedBackground({
        id: 'photo',
        name: 'Photo',
        type: 'photo',
        photoUri: 'file://original.jpg',
        source: 'file://original.jpg',
      });
    });
    await act(async () => result.current.setSelectedBackground(customBackground));
    await act(async () => result.current.restoreRunningResultDefaults());
    await act(async () => {
      resolve({ uri: 'file://resized.jpg', width: 1080, height: 1080 });
      await pending;
    });
    expect(mockSetBackgroundFromPhoto).not.toHaveBeenCalled();
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith('file://resized.jpg', { idempotent: true });
    expect(FileSystem.deleteAsync).not.toHaveBeenCalledWith(
      'file://original.jpg',
      expect.anything(),
    );
    unmount();
  });

  it('prepares only the latest photo and flushes the selected pose time before capture', async () => {
    readinessState.canSendMessage = true;
    readinessState.isInitialAvatarSynced = true;
    const { result } = renderHook(() => useShareEditor({ runningData: createRunningData() }));
    await waitFor(() => expect(mockSetCharacterVisible).toHaveBeenCalled());

    const resize = (name: string) => ({
      uri: `file://resized-${name}.jpg`,
      width: 1080,
      height: 1080,
    });
    let resolveA!: (value: ReturnType<typeof resize>) => void;
    let resolveB!: (value: ReturnType<typeof resize>) => void;
    jest
      .mocked(manipulateAsync)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveA = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveB = resolve;
          }),
      );
    jest.mocked(FileSystem.readAsStringAsync).mockImplementation(async (uri) => uri);

    let applyA!: Promise<void>;
    let applyB!: Promise<void>;
    let prepare!: Promise<void>;
    act(() => {
      applyA = result.current.setSelectedBackground(photo('A'));
    });
    act(() => {
      applyB = result.current.setSelectedBackground(photo('B'));
    });
    await act(async () => result.current.setSelectedPose(customPose));
    act(() => {
      result.current.setAnimationTime(0.75);
    });
    mockSetAnimationNormalizedTime.mockClear();
    act(() => {
      prepare = result.current.prepareSceneForCapture(() => true);
    });
    expect(mockSetBackgroundFromPhoto).not.toHaveBeenCalled();
    expect(mockSetAnimationNormalizedTime).not.toHaveBeenCalled();

    await act(async () => {
      resolveB(resize('B'));
      await Promise.all([applyB, prepare]);
    });
    await act(async () => {
      resolveA(resize('A'));
      await applyA;
    });
    expect(manipulateAsync).toHaveBeenCalledTimes(2);
    expect(mockSetBackgroundFromPhoto).toHaveBeenCalledTimes(1);
    expect(mockSetBackgroundFromPhoto).toHaveBeenCalledWith('file://resized-B.jpg');
    expect(mockSetAnimationNormalizedTime).toHaveBeenLastCalledWith(0.75);
  });
});
