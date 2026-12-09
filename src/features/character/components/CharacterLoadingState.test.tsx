import React from 'react';
import { Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { CharacterLoadingState } from './CharacterLoadingState';

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');

  return {
    __esModule: true,
    default: { View },
    Easing: {
      ease: (value: number) => value,
      out: (easing: (value: number) => number) => easing,
    },
    useAnimatedStyle: (styleFactory: () => unknown) => styleFactory(),
    useSharedValue: (value: unknown) => ({ value }),
    withTiming: (
      value: unknown,
      _config: unknown,
      callback?: (finished: boolean) => void
    ) => {
      callback?.(true);
      return value;
    },
  };
});

jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (callback: (...args: unknown[]) => void, ...args: unknown[]) => callback(...args),
}));

describe('CharacterLoadingState', () => {
  it('renders the character placeholder without using the Character loading component', () => {
    render(
      <CharacterLoadingState isLoading variant="running" minDisplayTime={0} fadeDuration={0}>
        <Text>character content</Text>
      </CharacterLoadingState>
    );

    expect(screen.getByText('캐릭터 로딩 중')).toBeTruthy();
    expect(screen.getByText('character content')).toBeTruthy();
  });
});
