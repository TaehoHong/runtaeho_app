import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { UnityView } from '../UnityView';
import { useUnityStore } from '~/stores/unity/unityStore';
import { UnityBridge } from '../../bridge/UnityBridge';

jest.mock('~/features/character/components/SpumUnityCharacterSurface', () => ({
  SpumUnityCharacterSurface: (props: object) => {
    const { View } = require('react-native');
    return <View testID="canvas" {...props} />;
  },
}));
jest.mock('../../bridge/UnityBridge', () => ({
  UnityBridge: { acknowledgeAvatarFrame: jest.fn() },
}));

it('publishes readiness from a mounted frame, retains it during reattachment and clears it on exit', () => {
  const ready = jest.fn();
  const error = jest.fn();
  const view = render(<UnityView testID="host" onUnityReady={ready} onUnityError={error} />);
  expect(view.queryByTestId('canvas')).toBeNull();
  fireEvent(view.getByTestId('host'), 'layout', { nativeEvent: { layout: { width: 393, height: 280 } } });
  expect(ready).not.toHaveBeenCalled();
  const avatar = { items: [], hairColor: '#ffc000' };
  fireEvent(view.getByTestId('canvas'), 'frameReady', avatar);
  expect(UnityBridge.acknowledgeAvatarFrame).toHaveBeenCalledWith(avatar.items, avatar.hairColor);
  expect(useUnityStore.getState().isSurfaceVisible).toBe(true);
  expect(ready).toHaveBeenCalledTimes(1);
  act(() => useUnityStore.getState().resetUnityState());
  expect(useUnityStore.getState().isSurfaceVisible).toBe(true);
  view.rerender(<UnityView testID="host" reattachToken={1} onUnityReady={ready} onUnityError={error} />);
  expect(ready).toHaveBeenCalledTimes(2);
  view.unmount();
  expect(useUnityStore.getState().isSurfaceVisible).toBe(false);
});
