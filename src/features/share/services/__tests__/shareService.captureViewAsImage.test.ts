import type { RefObject } from 'react';
import type { View } from 'react-native';
import { captureAndShare, captureViewAsImage } from '../shareService';
import { CANVAS_SIZE } from '../../constants/shareOptions';

const mockCaptureRef = jest.fn();
const mockReleaseCapture = jest.fn();
const mockCaptureAvatar = jest.fn();
const mockCompose = jest.fn();
const mockShareOpen = jest.fn();

jest.mock('react-native-view-shot', () => ({
  captureRef: (...args: unknown[]) => mockCaptureRef(...args),
  releaseCapture: (...args: unknown[]) => mockReleaseCapture(...args),
}));
jest.mock('react-native-share', () => ({
  __esModule: true,
  default: { open: (...args: unknown[]) => mockShareOpen(...args) },
}));
jest.mock('~/features/character/runtime/generatedJsSkiaCharacterRuntime', () => ({
  getGeneratedJsSkiaCharacterRuntime: () => ({ captureAvatar: mockCaptureAvatar }),
}));
jest.mock('../composeShareImage', () => ({
  composeShareImage: (...args: unknown[]) => mockCompose(...args),
}));

const stage = { current: {} as View } as RefObject<View | null>;

beforeEach(() => {
  jest.clearAllMocks();
  mockCaptureAvatar.mockResolvedValue('data:image/png;base64,scene');
  mockCaptureRef.mockResolvedValue('file://overlay.png');
  mockCompose.mockResolvedValue('file://share.png');
  mockShareOpen.mockResolvedValue({});
});

it('shares the SPUM scene with the measured export stage overlay at the output resolution', async () => {
  const result = await captureAndShare(stage, 'Title', 'Message');
  expect(result.success).toBe(true);
  expect(mockCaptureRef).toHaveBeenCalledWith(stage, expect.objectContaining(CANVAS_SIZE));
  expect(mockCompose).toHaveBeenCalledWith('data:image/png;base64,scene', 'file://overlay.png');
  expect(mockReleaseCapture).toHaveBeenCalledWith('file://overlay.png');
  expect(mockShareOpen).toHaveBeenCalledWith(expect.objectContaining({ url: 'file://share.png' }));
});

it('releases the intermediate overlay after a failed composition', async () => {
  mockCompose.mockRejectedValueOnce(new Error('PNG encoding failed'));
  await expect(captureViewAsImage(stage)).rejects.toThrow('PNG encoding failed');
  expect(mockReleaseCapture).toHaveBeenCalledWith('file://overlay.png');
  expect(mockShareOpen).not.toHaveBeenCalled();
});

it('does not export only the statistics when the character surface has unmounted', async () => {
  mockCaptureAvatar.mockRejectedValueOnce(new Error('No scene'));
  expect(await captureAndShare(stage)).toMatchObject({ success: false, message: 'No scene' });
  expect(mockCaptureRef).not.toHaveBeenCalled();
  expect(mockShareOpen).not.toHaveBeenCalled();
});
