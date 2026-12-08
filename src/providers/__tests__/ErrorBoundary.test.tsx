import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Text } from 'react-native';
import { ErrorBoundary } from '../ErrorBoundary';
import { reportError } from '~/config/sentry';

jest.mock('~/config/sentry', () => ({ reportError: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

it('reports a render failure once and recovers through the existing inquiry route', () => {
  const error = new Error('Synthetic rendering failure');
  error.name = 'Render Failure/1';
  let shouldThrow = true;
  function Screen() {
    if (shouldThrow) throw error;
    return <Text>Recovered screen</Text>;
  }
  const logs = [
    jest.spyOn(console, 'error'),
    jest.spyOn(console, 'group'),
    jest.spyOn(console, 'groupEnd'),
  ];
  logs.forEach((log) => log.mockImplementation(() => {}));
  try {
    const screen = render(
      <ErrorBoundary>
        <Screen />
      </ErrorBoundary>,
    );
    expect(screen.getByText('앱에 문제가 발생했어요')).toBeTruthy();
    shouldThrow = false;
    fireEvent.press(screen.getByText('오류 문의하기'));
    expect(router.push).toHaveBeenCalledWith(
      '/user/error-inquiry?errorCode=Render%20Failure%2F1&screenName=ErrorBoundary',
    );
    expect(screen.getByText('Recovered screen')).toBeTruthy();
    expect(reportError).toHaveBeenCalledTimes(1);
    expect(jest.mocked(reportError).mock.calls[0]?.[0]).toBe(error);
  } finally {
    logs.forEach((log) => log.mockRestore());
  }
});
