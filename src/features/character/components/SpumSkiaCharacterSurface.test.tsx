import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import type { JsCharacterRuntime } from '../runtime';
import { SpumSkiaCharacterSurface } from './SpumSkiaCharacterSurface';

const mockMakeImageSnapshotAsync = jest.fn();
const mockRedraw = jest.fn();
const mockSetGeneratedJsSkiaCaptureProvider = jest.fn();
const mockAtlas = jest.fn();
const mockCanvas = jest.fn();

jest.mock('@shopify/react-native-skia', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    Atlas: (props: unknown) => {
      mockAtlas(props);
      return null;
    },
    Canvas: ({
      children,
      ref: _ref,
      ...props
    }: {
      children?: React.ReactNode;
      ref?: unknown;
    }) => {
      mockCanvas(props);
      return (
        <View {...props}>{children}</View>
      );
    },
    FilterMode: {
      Nearest: 0,
    },
    Group: ({ children }: { children?: React.ReactNode }) => <View>{children}</View>,
    ImageFormat: {
      PNG: 4,
    },
    MipmapMode: {
      None: 0,
    },
    Skia: {
      RSXform: (scos: number, ssin: number, tx: number, ty: number) => ({
        scos,
        ssin,
        tx,
        ty,
      }),
      Color: (color: string) => `skia:${color}`,
      XYWHRect: (x: number, y: number, width: number, height: number) => ({
        x,
        y,
        width,
        height,
      }),
    },
    useCanvasRef: () => ({
      current: {
        makeImageSnapshotAsync: mockMakeImageSnapshotAsync,
        redraw: mockRedraw,
      },
    }),
    useImage: () => ({}),
  };
});

jest.mock('../runtime/generatedJsSkiaCharacterRuntime', () => ({
  setGeneratedJsSkiaCaptureProvider: (...args: unknown[]) =>
    mockSetGeneratedJsSkiaCaptureProvider(...args),
}));

const createRuntime = (): Pick<JsCharacterRuntime, 'getCurrentRenderLayers' | 'getState'> => ({
  getCurrentRenderLayers: () => ({
    layers: [],
    skipped: [],
    missingAssets: [],
    missingGeometry: [],
  }),
  getState: () => ({
    avatar: {
      hairColor: undefined,
      items: [],
    },
    background: null,
    motion: 'IDLE',
    normalizedTime: 0,
    pose: 'IDLE',
    ready: true,
    speed: 0,
    transform: {
      rotation: 0,
      scale: 1,
      visible: true,
      x: 0.5,
      y: 0.5,
    },
  }),
});

describe('SpumSkiaCharacterSurface', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockMakeImageSnapshotAsync.mockResolvedValue({
      encodeToBase64: () => 'encoded-png',
    });
  });

  it('exposes a stable wrapper identifier without overriding the Skia canvas native id', () => {
    render(
      <SpumSkiaCharacterSurface
        width={120}
        height={160}
        runtime={createRuntime()}
      />
    );

    const surface = screen.getByTestId('spum-skia-character-surface');

    expect(surface.props.nativeID)
      .toBe('spum-skia-character-surface');
    expect(mockCanvas).toHaveBeenCalledWith(
      expect.not.objectContaining({
        nativeID: expect.any(String),
      })
    );
    expect(mockCanvas).toHaveBeenCalledWith(
      expect.not.objectContaining({
        testID: 'spum-skia-character-surface',
      })
    );
    expect(surface.props.style).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          backgroundColor: 'transparent',
        }),
      ])
    );
  });

  it('registers a JS capture provider backed by the Skia canvas snapshot', async () => {
    render(
      <SpumSkiaCharacterSurface
        width={120}
        height={160}
        runtime={createRuntime()}
      />
    );

    await waitFor(() => {
      expect(mockSetGeneratedJsSkiaCaptureProvider).toHaveBeenCalledWith(
        expect.any(Function)
      );
    });

    const captureProvider = mockSetGeneratedJsSkiaCaptureProvider.mock.calls[0]?.[0] as
      | (() => Promise<string>)
      | undefined;

    await expect(captureProvider?.()).resolves.toBe('data:image/png;base64,encoded-png');
    expect(mockMakeImageSnapshotAsync).toHaveBeenCalledTimes(1);
  });

  it('does not register a JS capture provider when capture registration is disabled', () => {
    render(
      <SpumSkiaCharacterSurface
        width={120}
        height={160}
        runtime={createRuntime()}
        registerCaptureProvider={false}
      />
    );

    expect(mockSetGeneratedJsSkiaCaptureProvider).not.toHaveBeenCalled();
  });

  it('requests a native Skia redraw when the render revision changes', async () => {
    const { rerender } = render(
      <SpumSkiaCharacterSurface
        autoAdvanceAnimation={false}
        width={120}
        height={160}
        runtime={createRuntime()}
        renderRevision={1}
      />
    );

    await waitFor(() => {
      expect(mockRedraw).toHaveBeenCalledTimes(1);
    });

    rerender(
      <SpumSkiaCharacterSurface
        autoAdvanceAnimation={false}
        width={120}
        height={160}
        runtime={createRuntime()}
        renderRevision={2}
      />
    );

    await waitFor(() => {
      expect(mockRedraw).toHaveBeenCalledTimes(2);
    });
  });

  it('passes hair tint colors to Skia atlas drawing', async () => {
    const runtime = {
      ...createRuntime(),
      getCurrentRenderLayers: () => ({
        layers: [
          {
            key: 'UnitRoot/Hair#hair-file-id',
            path: 'UnitRoot/Hair',
            name: 'Hair',
            sortingOrder: 1,
            bundledPath: 'atlases/hair.png',
            sourceRect: { x: 0, y: 0, width: 10, height: 10 },
            sourceSize: { width: 10, height: 10 },
            pixelsToUnits: 10,
            sizeUnits: { width: 1, height: 1 },
            pivot: { x: 0.5, y: 0.5 },
            tintColor: '#112233',
            worldTransform: {
              position: { x: 0, y: 0, z: 0 },
              scale: { x: 1, y: 1, z: 1 },
              rotationDegrees: 0,
            },
          },
        ],
        skipped: [],
        missingAssets: [],
        missingGeometry: [],
      }),
    };

    render(
      <SpumSkiaCharacterSurface
        width={120}
        height={160}
        runtime={runtime}
      />
    );

    await waitFor(() => {
      expect(mockAtlas).toHaveBeenCalledWith(
        expect.objectContaining({
          colorBlendMode: 'modulate',
          colors: ['skia:#112233'],
        })
      );
    });
  });

  it('rerenders when the JS runtime state changes without auto-advancing animation time', async () => {
    let stateListener: (() => void) | null = null;
    let characterX = 0.25;
    const runtime = {
      ...createRuntime(),
      getCurrentRenderLayers: () => ({
        layers: [
          {
            key: 'UnitRoot/Body#body-file-id',
            path: 'UnitRoot/Body',
            name: 'Body',
            sortingOrder: 1,
            bundledPath: 'atlases/cloth.png',
            sourceRect: { x: 0, y: 0, width: 10, height: 10 },
            sourceSize: { width: 10, height: 10 },
            pixelsToUnits: 10,
            sizeUnits: { width: 1, height: 1 },
            pivot: { x: 0.5, y: 0.5 },
            worldTransform: {
              position: { x: 0, y: 0, z: 0 },
              scale: { x: 1, y: 1, z: 1 },
              rotationDegrees: 0,
            },
          },
        ],
        skipped: [],
        missingAssets: [],
        missingGeometry: [],
      }),
      getState: () => ({
        ...createRuntime().getState(),
        transform: {
          rotation: 0,
          scale: 1,
          visible: true,
          x: characterX,
          y: 0.5,
        },
      }),
      onStateChange: (listener: () => void) => {
        stateListener = listener;
        return () => {
          stateListener = null;
        };
      },
    };

    render(
      <SpumSkiaCharacterSurface
        autoAdvanceAnimation={false}
        width={120}
        height={160}
        runtime={runtime}
      />
    );

    await waitFor(() => {
      expect(mockAtlas).toHaveBeenCalledTimes(1);
    });
    const firstTransform = mockAtlas.mock.calls[0]?.[0]?.transforms?.[0];

    act(() => {
      characterX = 0.75;
      stateListener?.();
    });

    await waitFor(() => {
      expect(mockAtlas).toHaveBeenCalledTimes(2);
    });
    const secondTransform = mockAtlas.mock.calls[1]?.[0]?.transforms?.[0];

    expect(secondTransform?.tx).not.toBe(firstTransform?.tx);
  });
});
