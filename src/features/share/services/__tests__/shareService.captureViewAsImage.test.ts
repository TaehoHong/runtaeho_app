import type { RefObject } from 'react';
import type { View } from 'react-native';
import { Platform } from 'react-native';
import {
  captureAndShare,
  captureViewAsImage,
} from '~/features/share/services/shareService';
import { CANVAS_SIZE } from '~/features/share/constants/shareOptions';

const mockCaptureScreen = jest.fn();
const mockCaptureRef = jest.fn();

jest.mock('react-native-view-shot', () => ({
  captureScreen: (...args: unknown[]) => mockCaptureScreen(...args),
  captureRef: (...args: unknown[]) => mockCaptureRef(...args),
}));

jest.mock('react-native-share', () => ({
  __esModule: true,
  default: {
    open: jest.fn(),
  },
}));

describe('shareService', () => {
  const shareOpenMock = jest.requireMock('react-native-share').default.open as jest.Mock;
  const originalPlatformOS = Platform.OS;

  const createViewRef = (
    bounds: { x: number; y: number; width: number; height: number }
  ): RefObject<View | null> => ({
    current: {
      measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) =>
        callback(bounds.x, bounds.y, bounds.width, bounds.height),
    } as unknown as View,
  });

  beforeEach(() => {
    jest.clearAllMocks();

    mockCaptureScreen.mockResolvedValue('file://captured-screen.png');
    mockCaptureRef.mockResolvedValue('file://overlay-stage.png');
    shareOpenMock.mockResolvedValue({ success: true, app: 'com.example.share' });
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: originalPlatformOS });
  });

  it('captures the export stage directly on iOS', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });

    const exportStageRef = createViewRef({ x: 10, y: 20, width: 100, height: 125 });

    const result = await captureViewAsImage(exportStageRef);

    expect(mockCaptureRef).toHaveBeenCalledWith(exportStageRef, {
      format: 'png',
      quality: 1,
      result: 'tmpfile',
      width: CANVAS_SIZE.width,
      height: CANVAS_SIZE.height,
    });
    expect(mockCaptureScreen).not.toHaveBeenCalled();
    expect(result).toBe('file://overlay-stage.png');
  });

  it('captures the export stage directly on Android', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });

    const exportStageRef = createViewRef({ x: 10, y: 20, width: 100, height: 125 });

    const result = await captureViewAsImage(exportStageRef);

    expect(mockCaptureRef).toHaveBeenCalledWith(exportStageRef, {
      format: 'png',
      quality: 1,
      result: 'tmpfile',
      width: CANVAS_SIZE.width,
      height: CANVAS_SIZE.height,
    });
    expect(mockCaptureScreen).not.toHaveBeenCalled();
    expect(result).toBe('file://overlay-stage.png');
  });

  it('does not require Android native capture modules to be available', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });

    const exportStageRef = createViewRef({ x: 20, y: 54, width: 120, height: 140 });

    await expect(captureViewAsImage(exportStageRef)).resolves.toBe('file://overlay-stage.png');
  });

  it('shares the directly captured export image on Android', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });

    const exportStageRef = createViewRef({ x: 10, y: 20, width: 100, height: 125 });

    const result = await captureAndShare(exportStageRef, 'Title', 'Message');

    expect(shareOpenMock).toHaveBeenCalledWith({
      title: 'Title',
      message: 'Message',
      url: 'file://overlay-stage.png',
      type: 'image/png',
      failOnCancel: false,
    });
    expect(result).toEqual({
      success: true,
      app: 'com.example.share',
    });
  });

  it('returns a failed share result when capture throws', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
    mockCaptureRef.mockRejectedValueOnce(new Error('capture failed'));

    const exportStageRef = createViewRef({ x: 10, y: 20, width: 100, height: 125 });

    const result = await captureAndShare(exportStageRef, 'Title', 'Message');

    expect(result).toEqual({
      success: false,
      message: 'capture failed',
    });
    expect(shareOpenMock).not.toHaveBeenCalled();
  });
});
