import React from 'react';
import { render } from '@testing-library/react-native';
import { GlobalCharacterHost } from './GlobalCharacterHost';

const mockGetConfiguredCharacterRuntimeKind = jest.fn();

jest.mock('../runtime/characterRuntimeConfig', () => ({
  getConfiguredCharacterRuntimeKind: (...args: unknown[]) =>
    mockGetConfiguredCharacterRuntimeKind(...args),
}));

jest.mock('~/features/unity/components/GlobalUnityHost', () => ({
  GlobalUnityHost: () => {
    const { View } = require('react-native');
    return <View testID="unity-character-host" />;
  },
}));

jest.mock(
  './GlobalJsCharacterHost',
  () => ({
    GlobalJsCharacterHost: () => {
      const { View } = require('react-native');
      return <View testID="js-character-host" />;
    },
  }),
  {
    virtual: true,
  },
);

describe('GlobalCharacterHost', () => {
  beforeEach(() => {
    mockGetConfiguredCharacterRuntimeKind.mockReset();
    mockGetConfiguredCharacterRuntimeKind.mockReturnValue('unity');
  });

  it('renders the Unity host by default', () => {
    const { getByTestId, queryByTestId } = render(<GlobalCharacterHost />);

    expect(getByTestId('unity-character-host')).toBeTruthy();
    expect(queryByTestId('js-character-host')).toBeNull();
  });

  it('renders the JS Skia host only when js-skia is explicitly configured', () => {
    mockGetConfiguredCharacterRuntimeKind.mockReturnValue('js-skia');

    const { getByTestId, queryByTestId } = render(<GlobalCharacterHost />);

    expect(getByTestId('js-character-host')).toBeTruthy();
    expect(queryByTestId('unity-character-host')).toBeNull();
  });
});
