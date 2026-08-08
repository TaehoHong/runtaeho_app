import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { Modal } from 'react-native';
import { CharacterRuntimeSmokeOverlay } from './CharacterRuntimeSmokeOverlay';

const mockGetGeneratedJsSkiaCharacterRuntime = jest.fn();
const mockCreateGeneratedJsSkiaCharacterRuntime = jest.fn();
const mockSpumSkiaCharacterSurface = jest.fn();

jest.mock('../runtime/generatedJsSkiaCharacterRuntime', () => ({
  getGeneratedJsSkiaCharacterRuntime: () => mockGetGeneratedJsSkiaCharacterRuntime(),
  createGeneratedJsSkiaCharacterRuntime: () => mockCreateGeneratedJsSkiaCharacterRuntime(),
}));

jest.mock('./SpumUnityCharacterSurface', () => ({
  SpumUnityCharacterSurface: (props: unknown) => {
    const React = require('react');
    const { View } = require('react-native');
    mockSpumSkiaCharacterSurface(props);
    return React.createElement(View, { testID: 'mock-spum-skia-character-surface' });
  },
}));

const createRuntime = () => ({
  syncAvatar: jest.fn().mockResolvedValue('empty'),
  setCharacterMotion: jest.fn().mockResolvedValue(undefined),
  setCharacterSpeed: jest.fn().mockResolvedValue(undefined),
  setCharacterPosition: jest.fn().mockResolvedValue(undefined),
  setCharacterScale: jest.fn().mockResolvedValue(undefined),
  setCharacterVisible: jest.fn().mockResolvedValue(undefined),
  setAnimationNormalizedTime: jest.fn().mockResolvedValue(undefined),
  setCharacterRotation: jest.fn().mockResolvedValue(undefined),
});

describe('CharacterRuntimeSmokeOverlay', () => {
  const originalSmokeFlag = process.env.EXPO_PUBLIC_CHARACTER_SMOKE;

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.EXPO_PUBLIC_CHARACTER_SMOKE;
    mockGetGeneratedJsSkiaCharacterRuntime.mockReturnValue(createRuntime());
    mockCreateGeneratedJsSkiaCharacterRuntime.mockReturnValue(createRuntime());
  });

  afterEach(() => {
    jest.useRealTimers();
    process.env.EXPO_PUBLIC_CHARACTER_SMOKE = originalSmokeFlag;
  });

  it('stays disabled unless the JS Skia smoke flag is explicitly enabled', () => {
    render(<CharacterRuntimeSmokeOverlay />);

    expect(screen.queryByTestId('character-runtime-smoke-overlay')).toBeNull();
    expect(mockGetGeneratedJsSkiaCharacterRuntime).not.toHaveBeenCalled();
    expect(mockCreateGeneratedJsSkiaCharacterRuntime).not.toHaveBeenCalled();
  });

  it('renders a JS Skia surface and starts animation when explicitly enabled', async () => {
    jest.useFakeTimers();
    process.env.EXPO_PUBLIC_CHARACTER_SMOKE = '1';
    const runtime = createRuntime();
    mockCreateGeneratedJsSkiaCharacterRuntime.mockReturnValue(runtime);

    const { UNSAFE_queryByType } = render(<CharacterRuntimeSmokeOverlay />);

    expect(mockGetGeneratedJsSkiaCharacterRuntime).not.toHaveBeenCalled();
    expect(mockCreateGeneratedJsSkiaCharacterRuntime).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('character-runtime-smoke-overlay')).toBeTruthy();
    expect(UNSAFE_queryByType(Modal)).toBeNull();
    expect(screen.getByTestId('character-runtime-smoke-overlay').props.style)
      .toEqual(expect.objectContaining({
        backgroundColor: '#FFFFFF',
        borderColor: '#FF00FF',
        borderWidth: 2,
      }));
    expect(screen.getByTestId('mock-spum-skia-character-surface')).toBeTruthy();
    expect(mockSpumSkiaCharacterSurface).toHaveBeenCalledWith(
      expect.objectContaining({
        autoAdvanceAnimation: false,
        registerCaptureProvider: false,
        width: 220,
        height: 220,
        runtime,
      })
    );
    await waitFor(() => {
      expect(runtime.syncAvatar).toHaveBeenCalledWith(
        [
          expect.objectContaining({
            itemType: expect.objectContaining({ id: 1 }),
            name: 'New_Hair_01',
          }),
          expect.objectContaining({
            itemType: expect.objectContaining({ id: 2 }),
            name: 'New_Cloth_10',
          }),
          expect.objectContaining({
            itemType: expect.objectContaining({ id: 3 }),
            name: 'New_Pant_10',
          }),
        ],
        '#2B1A12'
      );
      expect(runtime.setCharacterMotion).toHaveBeenCalledWith('IDLE');
      expect(runtime.setCharacterSpeed).toHaveBeenCalledWith(3);
      expect(runtime.setCharacterPosition).toHaveBeenCalledWith(0.5, 0.5);
      expect(runtime.setCharacterScale).toHaveBeenCalledWith(2);
      expect(runtime.setCharacterVisible).toHaveBeenCalledWith(true);
      expect(runtime.setAnimationNormalizedTime).toHaveBeenCalledWith(0);
      expect(runtime.setCharacterRotation).toHaveBeenCalledWith(-18);
    });

    expect(screen.getByTestId('character-runtime-smoke-overlay').props.nativeID)
      .toBe('character-runtime-smoke-overlay-IDLE-1');

    act(() => {
      jest.advanceTimersByTime(450);
    });

    expect(runtime.setCharacterMotion).toHaveBeenCalledWith('MOVE');
    expect(runtime.setAnimationNormalizedTime).toHaveBeenCalledWith(0.35);
    expect(runtime.setCharacterRotation).toHaveBeenCalledWith(18);
    expect(screen.getByTestId('character-runtime-smoke-overlay').props.nativeID)
      .toBe('character-runtime-smoke-overlay-MOVE-2');

    act(() => {
      jest.advanceTimersByTime(450 * 3);
    });

    expect(runtime.setCharacterMotion).toHaveBeenCalledWith('ATTACK');
    expect(runtime.setCharacterMotion).toHaveBeenCalledWith('DAMAGED');
    expect(runtime.setCharacterMotion).toHaveBeenCalledWith('DEATH');
    expect(screen.getByTestId('character-runtime-smoke-overlay').props.nativeID)
      .toBe('character-runtime-smoke-overlay-DEATH-5');
    expect(mockSpumSkiaCharacterSurface.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(mockSpumSkiaCharacterSurface).toHaveBeenLastCalledWith(
      expect.objectContaining({
        renderRevision: 5,
      })
    );
  });
});
