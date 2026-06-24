import React from 'react';
import { render } from '@testing-library/react-native';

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
    jest.isolateModules(() => {
      // Force each test to evaluate GlobalCharacterHost imports after mocks are reset.
      require('./GlobalCharacterHost');
    });
  });

  it('renders the JS Skia host by default', () => {
    const { GlobalCharacterHost } = require('./GlobalCharacterHost');

    const { getByTestId, queryByTestId } = render(<GlobalCharacterHost />);

    expect(getByTestId('js-character-host')).toBeTruthy();
    expect(queryByTestId('global-js-character-host-overlay')).toBeNull();
  });
});
