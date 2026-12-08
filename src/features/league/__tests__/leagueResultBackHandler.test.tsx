import React from 'react';
import { act, render } from '@testing-library/react-native';
import { BackHandler } from 'react-native';
import { Stack } from 'expo-router/stack';
import LeagueLayout from '@/league/_layout';
import LeagueResultScreen from '@/league/result';
import LeagueResultDetailScreen from '@/league/result-detail';

let mockFocused = true;
const mockHandlers = new Set<() => boolean | null | undefined>();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ resultData: '{}' }),
  useFocusEffect: (effect: React.EffectCallback) => {
    require('react').useEffect(() => mockFocused ? effect() : undefined, [mockFocused, effect]);
  },
}));
jest.mock('expo-router/stack', () => ({
  Stack: Object.assign(
    ({ children }: React.PropsWithChildren) => children,
    { Screen: () => null },
  ),
}));
jest.mock('~/features/league/models/parseLeagueResult', () => ({ parseLeagueResult: () => ({ resultStatus: 'MAINTAINED' }) }));
jest.mock('~/features/league/screens/LeagueResultScreen', () => ({ LeagueResultScreen: () => null }));
jest.mock('~/features/league/screens/leagueResultDetail/LeagueResultDetailScreen', () => ({ LeagueResultDetailScreen: () => null }));

beforeEach(() => {
  mockFocused = true;
  mockHandlers.clear();
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    mockHandlers.add(handler);
    return { remove: () => { mockHandlers.delete(handler); } };
  });
});
afterEach(() => { jest.restoreAllMocks(); });

it('disables the native back gesture when each result screen is registered', () => {
  const layout = render(<LeagueLayout />);
  const screens = layout.UNSAFE_getAllByType(Stack.Screen);
  const result = screens.find(screen => screen.props.name === 'result');
  const detail = screens.find(screen => screen.props.name === 'result-detail');

  expect(result?.props.options).toMatchObject({ gestureEnabled: false });
  expect(detail?.props.options).toMatchObject({
    gestureEnabled: false,
    animation: 'none',
    contentStyle: { backgroundColor: 'transparent' },
  });
});

it.each([
  ['result', LeagueResultScreen],
  ['result detail', LeagueResultDetailScreen],
])('blocks back only while %s is focused and releases it for an overlaid notification', (_name, Screen) => {
  const screen = render(<Screen />);
  expect([...mockHandlers].some(handler => handler() === true)).toBe(true);

  mockFocused = false;
  act(() => { screen.rerender(<Screen />); });
  expect([...mockHandlers].some(handler => handler() === true)).toBe(false);

  mockFocused = true;
  act(() => { screen.rerender(<Screen />); });
  expect([...mockHandlers].some(handler => handler() === true)).toBe(true);
  screen.unmount();
  expect(mockHandlers.size).toBe(0);
});
