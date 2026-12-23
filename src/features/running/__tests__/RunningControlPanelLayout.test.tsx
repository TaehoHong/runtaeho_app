import React from 'react';
import { screen } from '@testing-library/react-native';
import { RunningTrackingPanel } from '~/features/running/screens/running/RunningTrackingPanel';
import { renderWithProviders } from '~/test-utils/renderWithProviders';

jest.mock('~/features/running/contexts/RunningContext', () => ({
  useRunning: () => ({
    pauseRunning: jest.fn(),
    resumeRunning: jest.fn(),
    elapsedTime: 120,
    distance: 400,
    stats: { bpm: 130, instantPace: { totalSeconds: 270 }, pace: { totalSeconds: 300 } },
  }),
}));

it('shows instant pace while running and average pace when paused', () => {
  const view = renderWithProviders(<RunningTrackingPanel phase="active" onStop={jest.fn()} />);
  expect(screen.getByText(`4'30"/km`)).toBeVisible();
  expect(screen.getByRole('button', { name: '러닝 일시정지' })).toBeEnabled();
  expect(screen.queryByRole('button', { name: '러닝 재개' })).toBeNull();

  view.rerender(<RunningTrackingPanel phase="paused" onStop={jest.fn()} />);
  expect(screen.getByText(`5'00"/km`)).toBeVisible();
  expect(screen.getByRole('button', { name: '러닝 재개' })).toBeEnabled();
  expect(screen.getByRole('button', { name: '러닝 종료' })).toBeEnabled();
  expect(screen.queryByRole('button', { name: '러닝 일시정지' })).toBeNull();
});
