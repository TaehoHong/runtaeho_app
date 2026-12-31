import React from 'react';
import { act, cleanup, render } from '@testing-library/react-native';
import { GlobalCharacterHost } from '../GlobalCharacterHost';
import { useCharacterStore } from '~/stores/character/characterStore';
import { useAuthStore } from '~/features/auth/stores/authStore';

const mockMount = jest.fn();
const mockUnmount = jest.fn();
jest.mock('../CharacterView', () => ({
  CharacterView: ({
    renderingEnabled = true,
    backgroundSource,
    track,
  }: {
    renderingEnabled?: boolean;
    backgroundSource?: number;
    track?: string;
  }) => {
    const React = require('react');
    const { View } = require('react-native');
    React.useEffect(() => {
      mockMount();
      return mockUnmount;
    }, []);
    return (
      <View
        testID="engine"
        accessibilityValue={{ now: backgroundSource }}
        accessibilityHint={track}
        accessibilityLabel={renderingEnabled ? 'rendering' : 'paused'}
      />
    );
  },
}));
jest.mock('../../hooks/useCharacterSessionController', () => ({
  useCharacterSessionController: () => ({ reattachToken: 0 }),
}));

const viewport = { owner: 'running' as const, frame: { x: 0, y: 0, width: 320, height: 200 } };

describe('global Character rendering lifetime', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    useAuthStore.setState({ isLoggedIn: true });
    useCharacterStore.getState().resetCharacterState();
    useCharacterStore.setState({
      activeViewport: viewport,
      isRendererReady: true,
      isAvatarReady: true,
    });
  });

  afterEach(() => {
    cleanup();
    // Drain deferred host measurements after the viewport refs are released.
    act(() => jest.runOnlyPendingTimers());
    jest.useRealTimers();
  });

  it('isolates running, avatar and league from editor backgrounds', () => {
    const view = render(<GlobalCharacterHost />);
    const active = () => view.getByTestId('engine').props.accessibilityHint;
    expect(active()).toBe('running');
    for (const owner of ['share', 'avatar', 'league', 'running'] as const) {
      act(() => useCharacterStore.getState().setActiveViewport({ ...viewport, owner }));
      expect(active()).toBe(
        owner === 'share' ? undefined : owner === 'avatar' ? 'avatar' : 'running',
      );
    }
    expect(mockMount).toHaveBeenCalledTimes(1);
  });

  it('previews a different background in the same viewport without changing the running scene', () => {
    const view = render(<GlobalCharacterHost backgroundSource={1} />);
    const source = () => view.getByTestId('engine').props.accessibilityValue.now;
    expect(source()).toBe(1);
    for (const avatarScene of [2, 3]) {
      act(() =>
        useCharacterStore
          .getState()
          .setActiveViewport({ ...viewport, owner: 'avatar', avatarScene }),
      );
      expect(source()).toBe(avatarScene);
    }
    act(() => useCharacterStore.getState().setActiveViewport(viewport));
    expect(source()).toBe(1);
    expect(mockMount).toHaveBeenCalledTimes(1);
  });

  it('pauses a hidden ready engine and resumes the same mounted instance on reentry', () => {
    const view = render(<GlobalCharacterHost />);
    expect(view.getByTestId('engine').props.accessibilityLabel).toBe('rendering');
    act(() => useCharacterStore.getState().clearActiveViewport());
    expect(view.getByTestId('engine').props.accessibilityLabel).toBe('paused');
    act(() => useCharacterStore.getState().setActiveViewport(viewport));
    expect(view.getByTestId('engine').props.accessibilityLabel).toBe('rendering');
    expect(mockMount).toHaveBeenCalledTimes(1);
    expect(mockUnmount).not.toHaveBeenCalled();
  });

  it('keeps the held exit viewport rendering until the native transition finishes', () => {
    const view = render(<GlobalCharacterHost />);
    act(() => {
      useCharacterStore.getState().beginViewportExit('running', 'source');
      useCharacterStore.getState().clearActiveViewport('running');
    });
    expect(view.getByTestId('engine').props.accessibilityLabel).toBe('rendering');
    act(() => useCharacterStore.getState().completeViewportExit('source'));
    expect(view.getByTestId('engine').props.accessibilityLabel).toBe('paused');
  });

  it('allows hidden bootstrap and avatar acknowledgements to finish before pausing', () => {
    const view = render(<GlobalCharacterHost />);
    act(() => {
      useCharacterStore.getState().resetReadyStates();
      useCharacterStore.getState().clearActiveViewport();
    });
    expect(view.getByTestId('engine').props.accessibilityLabel).toBe('rendering');
    act(() => useCharacterStore.getState().setRendererReady(true));
    expect(view.getByTestId('engine').props.accessibilityLabel).toBe('rendering');
    act(() => useCharacterStore.getState().setAvatarReady(true));
    expect(view.getByTestId('engine').props.accessibilityLabel).toBe('paused');
    act(() => useCharacterStore.getState().setAvatarReady(false));
    expect(view.getByTestId('engine').props.accessibilityLabel).toBe('rendering');
  });

  it('suspends frame advancement in the background and resumes without remounting', () => {
    const view = render(<GlobalCharacterHost />);
    act(() => useCharacterStore.getState().setSessionStatus('backgrounded', 'appstate:background'));
    expect(view.getByTestId('engine').props.accessibilityLabel).toBe('paused');
    act(() => useCharacterStore.getState().setSessionStatus('reattaching', 'appstate:active'));
    expect(view.getByTestId('engine').props.accessibilityLabel).toBe('rendering');
    expect(mockMount).toHaveBeenCalledTimes(1);
  });

  it('pauses on logout despite readiness reset and allows the next login to bootstrap', () => {
    const view = render(<GlobalCharacterHost />);
    act(() => {
      useAuthStore.getState().setLoggedIn(false);
      useCharacterStore.getState().resetCharacterState();
    });
    expect(view.getByTestId('engine').props.accessibilityLabel).toBe('paused');
    act(() => {
      useAuthStore.getState().setLoggedIn(true);
    });
    expect(view.getByTestId('engine').props.accessibilityLabel).toBe('rendering');
    expect(mockMount).toHaveBeenCalledTimes(1);
  });
});
