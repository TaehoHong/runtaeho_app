import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { JsCharacterRuntime } from '../runtime/JsCharacterRuntime';
import { SPUM_RUNTIME_MANIFEST, SPUM_RUNTIME_ATLAS_MANIFEST } from '../generated';
import { getGeneratedJsSkiaCharacterRuntime } from '../runtime';
import * as spumImages from '../skia/spumImages';
import { captureSpumScenePicture, SpumCharacterSurface } from './SpumCharacterSurface';

jest.mock('../generated/spum-runtime-atlas-assets.generated', () => ({
  SPUM_RUNTIME_ATLAS_ASSETS: {
    ...jest.requireActual('../generated/spum-runtime-atlas-assets.generated')
      .SPUM_RUNTIME_ATLAS_ASSETS,
    'atlases/hair.png': 90123,
  },
}));

const mockImageLoads = jest.fn();
const mockSceneImage = jest.fn();
const mockGroup = jest.fn();
const mockDrawAsPicture = jest.fn();
const mockImage = { width: () => 1024, height: () => 1024 };
const mockCanvasRef = { current: { redraw: jest.fn() } };

jest.mock('@shopify/react-native-skia', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    drawAsPicture: (...args: unknown[]) => mockDrawAsPicture(...args),
    Fill: ({ color }: { color: string }) => <View testID={color} />,
    Canvas: ({ children }: { children?: React.ReactNode }) => <View>{children}</View>,
    Group: (props: { children?: React.ReactNode; origin?: unknown }) => {
      mockGroup(props);
      return <View testID={props.origin ? 'canvas-transform' : undefined}>{props.children}</View>;
    },
    Image: ({ children }: { children?: React.ReactNode }) => <View>{children}</View>,
    BlendColor: () => null,
    FilterMode: { Nearest: 0 },
    MipmapMode: { None: 0 },
    ImageFormat: { PNG: 4 },
    Skia: {
      Color: (value: unknown) => value,
      Matrix: () => ({ concat: jest.fn() }),
      XYWHRect: (x: number, y: number, width: number, height: number) => ({ x, y, width, height }),
    },
    useCanvasRef: () => mockCanvasRef,
    useImage: (source: number) => mockSceneImage(source),
    loadData: async (source: number) => {
      mockImageLoads(source);
      return mockImage;
    },
  };
});

const makeRuntime = () =>
  new JsCharacterRuntime({
    spumManifest: SPUM_RUNTIME_MANIFEST,
    spumAtlasManifest: SPUM_RUNTIME_ATLAS_MANIFEST,
  });

describe('SpumCharacterSurface', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockImageLoads.mockReset();
  });

  it.each([
    [390, 420],
    [320, 200],
    [300, 440],
  ])('loads the selected track only for the running scene at %i × %i', async (width, height) => {
    mockSceneImage.mockReturnValue(mockImage);
    const props = {
      runtime: new JsCharacterRuntime({ sprout: true }),
      width,
      height,
      backgroundSource: 99,
      autoAdvanceAnimation: false,
      registerCaptureProvider: false,
    };
    const view = render(<SpumCharacterSurface {...props} track="running" />);
    await waitFor(() => expect(mockSceneImage).toHaveBeenCalledWith(99));
    mockSceneImage.mockClear();
    view.rerender(<SpumCharacterSurface {...props} track="login" />);
    expect(mockSceneImage).not.toHaveBeenCalled();
  });

  it('preserves the custom background when returning from the running tab', async () => {
    const runtime = makeRuntime();
    await runtime.setBackgroundColor('#a02c73');
    const props = {
      width: 390,
      height: 420,
      runtime,
      autoAdvanceAnimation: false,
      registerCaptureProvider: false,
    };
    const view = render(<SpumCharacterSurface {...props} track="running" />);
    await waitFor(() => expect(mockImageLoads).toHaveBeenCalled());
    expect(screen.queryByTestId('#a02c73')).toBeNull();
    view.rerender(<SpumCharacterSurface {...props} />);
    expect(screen.getByTestId('#a02c73')).toBeTruthy();
  });

  it('renders the runtime scene selected when capture starts, even if it changes before drawing', async () => {
    const runtime = getGeneratedJsSkiaCharacterRuntime();
    const picture = { dispose: jest.fn() };
    mockDrawAsPicture.mockImplementation(async (scene) => {
      render(scene);
      return picture;
    });

    await runtime.setCharacterVisible(false);
    await runtime.setBackgroundColor('#112233');
    const capture = captureSpumScenePicture({ width: 1080, height: 1350 });
    await runtime.setBackgroundColor('#445566');

    await expect(capture).resolves.toBe(picture);
    expect(screen.getByTestId('#112233')).toBeOnTheScreen();
    expect(screen.queryByTestId('#445566')).toBeNull();
    expect(mockDrawAsPicture).toHaveBeenCalledWith(expect.anything(), {
      x: 0,
      y: 0,
      width: 1080,
      height: 1350,
    });
  });

  it('retains loaded atlas images when only the animation time changes', async () => {
    const runtime = makeRuntime();
    render(
      <SpumCharacterSurface
        width={256}
        height={256}
        runtime={runtime}
        autoAdvanceAnimation={false}
        registerCaptureProvider={false}
      />,
    );
    await waitFor(() => expect(mockImageLoads).toHaveBeenCalled());
    const initialLoadCount = mockImageLoads.mock.calls.length;
    expect(initialLoadCount).toBeGreaterThan(0);
    await act(async () => {
      await runtime.setAnimationNormalizedTime(0.2);
    });
    expect(mockImageLoads).toHaveBeenCalledTimes(initialLoadCount);
  });

  it('acknowledges each submitted outfit when the loaded canvas is paused', async () => {
    const runtime = makeRuntime();
    const ready = jest.fn();
    render(
      <SpumCharacterSurface
        width={256}
        height={256}
        runtime={runtime}
        autoAdvanceAnimation={false}
        registerCaptureProvider={false}
        onFrameReady={ready}
      />,
    );
    await waitFor(() => expect(ready).toHaveBeenCalledTimes(1));
    await act(async () => {
      await runtime.syncAvatar([], '#ffffff');
    });
    await waitFor(() => expect(ready).toHaveBeenCalledTimes(2));
    await act(async () => {
      await runtime.syncAvatar([], '#ffffff');
    });
    await waitFor(() => expect(ready).toHaveBeenCalledTimes(3));
    expect(ready).toHaveBeenLastCalledWith({ items: [], hairColor: '#ffffff' });
  });

  it('delivers the first frame after a transient atlas load rejection', async () => {
    jest.isolateModules(() => {
      const fresh = jest.requireActual<typeof spumImages>('../skia/spumImages');
      jest.spyOn(spumImages, 'loadSpumAtlases').mockImplementation(fresh.loadSpumAtlases);
    });
    const hairAsset = jest.requireMock('../generated/spum-runtime-atlas-assets.generated')
      .SPUM_RUNTIME_ATLAS_ASSETS['atlases/hair.png'];
    let hairLoads = 0;
    mockImageLoads.mockImplementation((source: number) => {
      if (source === hairAsset && ++hairLoads === 1)
        throw new Error('temporary atlas read failure');
    });
    const ready = jest.fn();
    const error = jest.fn();
    render(
      <SpumCharacterSurface
        width={256}
        height={256}
        runtime={makeRuntime()}
        autoAdvanceAnimation={false}
        registerCaptureProvider={false}
        onFrameReady={ready}
        onSurfaceError={error}
      />,
    );
    expect(ready).not.toHaveBeenCalled();
    await waitFor(() => expect(ready).toHaveBeenCalledTimes(1));
    expect(hairLoads).toBe(2);
    expect(error).not.toHaveBeenCalled();
  });

  it('updates rotation and visibility with the app React Compiler enabled', async () => {
    const { transformFileSync } = require('@babel/core');
    const path = require('path');
    const result = transformFileSync(path.join(__dirname, 'SpumCharacterSurface.tsx'), {
      configFile: path.resolve(__dirname, '../../../../babel.config.js'),
      caller: {
        name: 'metro',
        bundler: 'metro',
        platform: 'ios',
        isDev: true,
        supportsReactCompiler: true,
      },
    });
    if (!result?.code) throw new Error('Surface compilation failed');
    const compiledExports = {} as { SpumCharacterSurface: typeof SpumCharacterSurface };
    new Function('require', 'module', 'exports', result.code)(
      require,
      { exports: compiledExports },
      compiledExports,
    );
    const CompiledSurface = compiledExports.SpumCharacterSurface;
    const runtime = makeRuntime();
    render(
      <CompiledSurface
        width={256}
        height={256}
        runtime={runtime}
        autoAdvanceAnimation={false}
        registerCaptureProvider={false}
      />,
    );

    await act(async () => {
      await runtime.setCharacterRotation(90);
    });
    const outerGroups = mockGroup.mock.calls
      .map(([props]) => props)
      .filter((props) => props.origin);
    expect(outerGroups[outerGroups.length - 1].transform).toEqual([{ rotate: Math.PI / 2 }]);

    await act(async () => {
      await runtime.setCharacterVisible(false);
    });
    expect(screen.queryByTestId('canvas-transform')).toBeNull();
  });
});
