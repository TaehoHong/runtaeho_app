import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, Modal, Platform } from 'react-native';
import { RunningCountdown } from '../screens/running/RunningCountdown';

const initialState = AppState.currentState;
const initialPlatform = Platform.OS;

beforeEach(() => {
  jest.useFakeTimers();
  Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  Object.defineProperty(AppState, 'currentState', { configurable: true, value: initialState });
  Object.defineProperty(Platform, 'OS', { configurable: true, value: initialPlatform });
});

it('shows only 3, 2, 1 and dismisses at the original deadline even after a late mount', () => {
  render(<RunningCountdown startedAt={Date.now() - 250} onCancel={jest.fn()} />);
  expect(screen.getByRole('timer', { name: '3' })).toBeOnTheScreen();
  act(() => jest.advanceTimersByTime(750));
  expect(screen.getByRole('timer', { name: '2' })).toBeOnTheScreen();
  act(() => jest.advanceTimersByTime(1000));
  expect(screen.getByRole('timer', { name: '1' })).toBeOnTheScreen();
  act(() => jest.advanceTimersByTime(1000));
  expect(screen.queryByRole('timer')).toBeNull();
});

it('hides while inactive and never replays an expired digit on return', () => {
  const events = jest.spyOn(AppState, 'addEventListener');
  render(<RunningCountdown startedAt={Date.now()} onCancel={jest.fn()} />);
  const onChange = events.mock.calls.find(([event]) => event === 'change')![1];
  act(() => onChange('inactive'));
  expect(screen.queryByRole('timer')).toBeNull();
  act(() => jest.advanceTimersByTime(3100));
  act(() => onChange('active'));
  expect(screen.queryByRole('timer')).toBeNull();
});

it('opens the Android dialog after hiding the host status bar and handles back and escape', () => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
  const cancel = jest.fn();
  render(<RunningCountdown startedAt={Date.now()} onCancel={cancel} />);
  act(() => jest.advanceTimersByTime(32));
  expect(screen.getByRole('timer', { name: '3' })).toBeOnTheScreen();
  fireEvent(screen.UNSAFE_getByType(Modal), 'requestClose');
  expect(cancel).toHaveBeenCalledTimes(1);
  fireEvent(screen.getByRole('timer'), 'accessibilityEscape');
  expect(cancel).toHaveBeenCalledTimes(2);
});
