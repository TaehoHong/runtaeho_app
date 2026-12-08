import type { RefObject } from 'react';
import type { View } from 'react-native';
import { captureAndShare, captureViewAsImage } from '../shareService';
import { CANVAS_SIZE } from '../../constants/shareOptions';

const mockCaptureRef = jest.fn();
const mockReleaseCapture = jest.fn();
const mockCapturePicture = jest.fn();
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
jest.mock('~/features/character/components/SpumUnityCharacterSurface', () => ({
  captureSpumScenePicture: (...args: unknown[]) => mockCapturePicture(...args),
}));
jest.mock('../composeShareImage', () => ({
  composeShareImage: (...args: unknown[]) => mockCompose(...args),
}));

const picture = { dispose: jest.fn() };
const stage = { current: {} as View } as RefObject<View | null>;

beforeEach(() => {
  jest.clearAllMocks();
  mockCapturePicture.mockResolvedValue(picture);
  mockCaptureRef.mockResolvedValue('file://overlay.png');
  mockCompose.mockResolvedValue('file://share.png');
  mockShareOpen.mockResolvedValue({});
});

it('shares the SPUM scene with the measured export stage overlay at the output resolution', async () => {
  const result = await captureAndShare(stage, 'Title', 'Message');
  expect(result.success).toBe(true);
  expect(mockCaptureRef).toHaveBeenCalledWith(stage, expect.objectContaining(CANVAS_SIZE));
  expect(mockCapturePicture).toHaveBeenCalledWith(CANVAS_SIZE);
  expect(mockCompose).toHaveBeenCalledWith(picture, 'file://overlay.png');
  expect(picture.dispose).toHaveBeenCalledTimes(1);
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
  mockCapturePicture.mockRejectedValueOnce(new Error('No scene'));
  expect(await captureAndShare(stage)).toMatchObject({
    success: false,
    message: expect.any(String),
  });
  expect(mockCaptureRef).not.toHaveBeenCalled();
  expect(mockShareOpen).not.toHaveBeenCalled();
});

it('returns semantic cancellation and never opens a sheet after the session leaves during capture', async () => {
  let current = true;
  mockCompose.mockImplementationOnce(async () => {
    current = false;
    return 'file://share.png';
  });

  await expect(
    captureAndShare(stage, undefined, undefined, undefined, () => current),
  ).resolves.toEqual({
    success: false,
    cancelled: true,
  });
  expect(mockShareOpen).not.toHaveBeenCalled();
  expect(picture.dispose).toHaveBeenCalledTimes(1);
});

it('returns semantic cancellation when the native share sheet is dismissed', async () => {
  mockShareOpen.mockResolvedValueOnce({ success: false, dismissedAction: true });
  await expect(captureAndShare(stage)).resolves.toEqual({ success: false, cancelled: true });
});
