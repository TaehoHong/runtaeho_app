import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { CharacterView } from '../CharacterView';
import { useCharacterStore } from '~/stores/character/characterStore';
import { CharacterBridge } from '../../bridge/CharacterBridge';

jest.mock('~/features/character/components/SpumCharacterSurface', () => ({
  SpumCharacterSurface: (props: object) => {
    const { View } = require('react-native');
    return <View testID="canvas" {...props} />;
  },
}));
jest.mock('../../bridge/CharacterBridge', () => ({
  CharacterBridge: { acknowledgeAvatarFrame: jest.fn() },
}));

it('publishes readiness from a mounted frame, retains it during reattachment and clears it on exit', () => {
  const ready = jest.fn();
  const error = jest.fn();
  const view = render(
    <CharacterView testID="host" onCharacterReady={ready} onCharacterError={error} />,
  );
  expect(view.queryByTestId('canvas')).toBeNull();
  fireEvent(view.getByTestId('host'), 'layout', {
    nativeEvent: { layout: { width: 393, height: 280 } },
  });
  expect(ready).not.toHaveBeenCalled();
  const avatar = { items: [], hairColor: '#ffc000' };
  fireEvent(view.getByTestId('canvas'), 'frameReady', avatar);
  expect(CharacterBridge.acknowledgeAvatarFrame).toHaveBeenCalledWith(
    avatar.items,
    avatar.hairColor,
  );
  expect(useCharacterStore.getState().isSurfaceVisible).toBe(true);
  expect(ready).toHaveBeenCalledTimes(1);
  act(() => useCharacterStore.getState().resetCharacterState());
  expect(useCharacterStore.getState().isSurfaceVisible).toBe(true);
  view.rerender(
    <CharacterView
      testID="host"
      reattachToken={1}
      onCharacterReady={ready}
      onCharacterError={error}
    />,
  );
  expect(ready).toHaveBeenCalledTimes(2);
  view.unmount();
  expect(useCharacterStore.getState().isSurfaceVisible).toBe(false);
});
