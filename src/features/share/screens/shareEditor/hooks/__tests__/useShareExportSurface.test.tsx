import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useEffect } from 'react';
import type { RefObject } from 'react';
import type { View } from 'react-native';
import type { ViewBounds } from '~/features/share/services/shareService';
import { useShareExportSurface } from '../useShareExportSurface';

const mockSetActiveViewport = jest.fn();
const mockClearActiveViewport = jest.fn();
const mockUseFocusEffect = jest.fn();
let mockSafeAreaTop = 0;

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: mockSafeAreaTop, bottom: 0, left: 0, right: 0 }),
}));

const mockCharacterStoreState = {
  setActiveViewport: mockSetActiveViewport,
  clearActiveViewport: mockClearActiveViewport,
  renderedViewport: null,
};

jest.mock('expo-router/react-navigation', () => ({
  useFocusEffect: (...args: unknown[]) => mockUseFocusEffect(...args),
}));

jest.mock('~/stores/character/characterStore', () => ({
  useCharacterStore: Object.assign(
    (selector: (state: typeof mockCharacterStoreState) => unknown) =>
      selector(mockCharacterStoreState),
    {
      getState: () => mockCharacterStoreState,
    },
  ),
}));

describe('useShareExportSurface', () => {
  const originalRequestAnimationFrame = global.requestAnimationFrame;
  const originalCancelAnimationFrame = global.cancelAnimationFrame;
  let animationFrameQueue: Map<number, FrameRequestCallback>;
  let nextAnimationFrameId: number;
  let focused: boolean;

  const flushAnimationFrame = async () => {
    const queuedEntries = Array.from(animationFrameQueue.entries());
    animationFrameQueue.clear();

    await act(async () => {
      queuedEntries.forEach(([, callback]) => callback(0));
      await Promise.resolve();
    });
  };

  const flushAnimationFrames = async (count: number) => {
    for (let frame = 0; frame < count; frame += 1) {
      await flushAnimationFrame();
    }
  };

  const createPreviewRef = (
    measurements: ViewBounds[],
    options: { asyncCallback?: boolean } = {},
  ): RefObject<View | null> => {
    const fallbackMeasurement = measurements[measurements.length - 1] ?? {
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    };
    const remainingMeasurements = [...measurements];

    return {
      current: {
        measureInWindow: (
          callback: (x: number, y: number, width: number, height: number) => void,
        ) => {
          const frame = remainingMeasurements.shift() ?? fallbackMeasurement;
          if (options.asyncCallback) {
            requestAnimationFrame(() => {
              callback(frame.x, frame.y, frame.width, frame.height);
            });
            return;
          }

          callback(frame.x, frame.y, frame.width, frame.height);
        },
      } as View,
    };
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockSafeAreaTop = 0;
    animationFrameQueue = new Map();
    nextAnimationFrameId = 1;

    global.requestAnimationFrame = ((callback: FrameRequestCallback) => {
      const frameId = nextAnimationFrameId;
      nextAnimationFrameId += 1;
      animationFrameQueue.set(frameId, callback);
      return frameId;
    }) as typeof global.requestAnimationFrame;

    global.cancelAnimationFrame = ((frameId: number) => {
      animationFrameQueue.delete(frameId);
    }) as typeof global.cancelAnimationFrame;

    focused = true;
    mockUseFocusEffect.mockImplementation((effect: () => void | (() => void)) => {
      const isFocused = focused;
      useEffect(() => (isFocused ? effect() : undefined), [effect, isFocused]);
    });
  });

  afterEach(() => {
    global.requestAnimationFrame = originalRequestAnimationFrame;
    global.cancelAnimationFrame = originalCancelAnimationFrame;
  });

  it('keeps the next screen’s viewport after blur and remeasures when share regains focus', async () => {
    let y = 148;
    const previewRef = {
      current: {
        measureInWindow: (
          callback: (x: number, y: number, width: number, height: number) => void,
        ) => callback(16, y, 398, 497.5),
      } as View,
    };
    const { result, rerender } = renderHook(
      ({ isLoading }: { isLoading: boolean }) => useShareExportSurface({ previewRef, isLoading }),
      { initialProps: { isLoading: false } },
    );
    await flushAnimationFrames(6);
    expect(mockSetActiveViewport.mock.lastCall?.[0].frame.y).toBe(148);
    await act(async () => result.current.syncPreviewViewportForScroll(20));

    focused = false;
    rerender({ isLoading: false });
    expect(mockClearActiveViewport).toHaveBeenCalledWith('share');
    mockSetActiveViewport.mockClear();

    y = 180;
    mockSafeAreaTop = 12;
    rerender({ isLoading: true });
    await act(async () => {
      result.current.syncPreviewViewportForScroll(40);
      result.current.syncPreviewViewport();
    });
    await flushAnimationFrames(6);
    expect(mockSetActiveViewport).not.toHaveBeenCalled();

    focused = true;
    rerender({ isLoading: false });
    await flushAnimationFrames(6);
    expect(mockSetActiveViewport).toHaveBeenCalledTimes(1);
    expect(mockSetActiveViewport.mock.lastCall?.[0].frame.y).toBe(180);
  });

  it('rejects missing layout and restores the preview so export can retry', async () => {
    jest.useFakeTimers();
    try {
      const previewRef = { current: null };
      const { result } = renderHook(() =>
        useShareExportSurface({
          previewRef,
          isLoading: false,
        }),
      );

      let completion!: Promise<ViewBounds>;
      act(() => {
        completion = result.current.prepareExportSurface();
      });
      expect(result.current.isExportSurfaceVisible).toBe(true);
      const timedOut = expect(completion).rejects.toThrow('Share export layout did not arrive');
      await act(async () => {
        jest.advanceTimersByTime(1200);
      });
      await timedOut;
      await act(async () => result.current.restorePreviewSurface());
      expect(result.current.isExportSurfaceVisible).toBe(false);

      act(() => {
        completion = result.current.prepareExportSurface();
      });
      const cancelled = expect(completion).rejects.toThrow('Share export layout was interrupted');
      await act(async () => result.current.restorePreviewSurface());
      await cancelled;
    } finally {
      jest.useRealTimers();
    }
  });

  it('publishes the stabilized preview viewport after layout settles', async () => {
    const previewRef = createPreviewRef([
      { x: 16, y: 89, width: 398, height: 497.66668701171875 },
      { x: 16, y: 148, width: 398, height: 497.66668701171875 },
      { x: 16, y: 148, width: 398, height: 497.66668701171875 },
    ]);

    renderHook(() => useShareExportSurface({ previewRef, isLoading: false }));

    await flushAnimationFrames(4);
    expect(mockSetActiveViewport).not.toHaveBeenCalled();

    await flushAnimationFrames(1);

    await waitFor(() => {
      expect(mockSetActiveViewport).toHaveBeenCalledTimes(1);
    });

    expect(mockSetActiveViewport).toHaveBeenCalledWith({
      owner: 'share',
      borderRadius: 16,
      frame: { x: 16, y: 148, width: 398, height: 497.66668701171875 },
    });
  });

  it('remeasures an already settled viewport when a later safe-area update moves its ancestor', async () => {
    let y = 56;
    const previewRef = {
      current: {
        measureInWindow: (
          callback: (x: number, y: number, width: number, height: number) => void,
        ) => callback(20, y, 353, 300),
      } as View,
    };
    const { rerender } = renderHook(() => useShareExportSurface({ previewRef, isLoading: false }));
    await flushAnimationFrames(6);
    expect(mockSetActiveViewport.mock.lastCall?.[0].frame.y).toBe(56);

    y = 115;
    mockSafeAreaTop = 59;
    rerender({});
    await flushAnimationFrames(6);
    expect(mockSetActiveViewport.mock.lastCall?.[0].frame.y).toBe(115);
  });

  it('waits for async measureInWindow callbacks before giving up on the preview viewport', async () => {
    const previewRef = createPreviewRef(
      [
        { x: 16, y: 148, width: 398, height: 497.66668701171875 },
        { x: 16, y: 148, width: 398, height: 497.66668701171875 },
      ],
      { asyncCallback: true },
    );

    renderHook(() => useShareExportSurface({ previewRef, isLoading: true }));

    await flushAnimationFrames(5);

    await waitFor(() => {
      expect(mockSetActiveViewport).toHaveBeenCalledTimes(1);
    });

    expect(mockSetActiveViewport).toHaveBeenCalledWith({
      owner: 'share',
      borderRadius: 16,
      frame: { x: 16, y: 148, width: 398, height: 497.66668701171875 },
    });
  });
});
