import React from 'react';

interface ReactTestRendererInstance {
  update(element: React.ReactElement): void;
  unmount(): void;
}

interface ReactTestRendererModule {
  create(element: React.ReactElement): ReactTestRendererInstance;
  act(callback: () => void | Promise<void>): Promise<void>;
}

const TestRenderer = require('react-test-renderer') as ReactTestRendererModule;
const { act } = TestRenderer;

const mockDispatchViewManagerCommand = jest.fn((
  _reactTag: number,
  _commandID: number,
  _commandArgs: unknown[]
) => undefined);
const mockGetViewManagerConfig = jest.fn((_name: string) => ({
  Commands: {
    reattachUnityView: 4,
  },
}));
const mockFindNodeHandle = jest.fn((_node: unknown) => 101);
const mockSyncReadyState = jest.fn();
const mockResetGameObjectReady = jest.fn();

jest.mock('react-native', () => {
  const React = require('react');

  const MockNativeUnityView = React.forwardRef(
    function MockNativeUnityView(props: Record<string, unknown>, _ref: unknown) {
      return React.createElement('UnityView', props);
    }
  );

  return {
    Platform: {
      OS: 'ios',
    },
    findNodeHandle: (node: unknown) => mockFindNodeHandle(node),
    requireNativeComponent: () => MockNativeUnityView,
    StyleSheet: {
      create: (styles: Record<string, unknown>) => styles,
    },
    UIManager: {
      dispatchViewManagerCommand: (
        reactTag: number,
        commandID: number,
        commandArgs: unknown[]
      ) => mockDispatchViewManagerCommand(reactTag, commandID, commandArgs),
      getViewManagerConfig: (name: string) => mockGetViewManagerConfig(name),
    },
  };
});

jest.mock('~/features/unity/bridge/UnityBridge', () => ({
  UnityBridge: {
    syncReadyState: () => mockSyncReadyState(),
  },
}));

jest.mock('~/features/unity/services/UnityService', () => ({
  unityService: {
    resetGameObjectReady: () => mockResetGameObjectReady(),
  },
}));

const { UnityView } = require('~/features/unity/components/UnityView') as {
  UnityView: React.FC<{ reattachToken?: number }>;
};

describe('UnityView reattach command', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSyncReadyState.mockResolvedValue(true);
    mockResetGameObjectReady.mockResolvedValue(undefined);
  });

  it('dispatches native reattach command when token changes', async () => {
    let renderer: ReactTestRendererInstance | undefined;

    await act(async () => {
      renderer = TestRenderer.create(<UnityView reattachToken={0} />);
      await Promise.resolve();
    });

    expect(mockSyncReadyState).toHaveBeenCalled();
    expect(mockDispatchViewManagerCommand).not.toHaveBeenCalled();

    await act(async () => {
      renderer?.update(<UnityView reattachToken={1} />);
      await Promise.resolve();
    });

    expect(mockGetViewManagerConfig).toHaveBeenCalledWith('RunTaehoUnityView');
    expect(mockDispatchViewManagerCommand).toHaveBeenCalledWith(101, 4, []);

    await act(async () => {
      renderer?.unmount();
      await Promise.resolve();
    });
  });
});
