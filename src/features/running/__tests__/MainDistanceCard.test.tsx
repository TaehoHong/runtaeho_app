import React from 'react';
import { screen } from '@testing-library/react-native';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { MainDistanceCard } from '../components/MainDistanceCard';

let mockDistance = 0;
jest.mock('../contexts/RunningContext', () => ({
  useRunning: () => ({ distance: mockDistance }),
}));

it('shows the save threshold before stopping until the raw distance reaches 10 m', () => {
  mockDistance = 9.6;
  const view = renderWithProviders(<MainDistanceCard />);
  expect(screen.getByText('기록을 저장하려면 10m 이상 측정해야 해요.')).toBeOnTheScreen();
  mockDistance = 10;
  view.rerender(<MainDistanceCard />);
  expect(screen.getByText('현재 누적 거리')).toBeOnTheScreen();
  mockDistance = 0;
  view.rerender(<MainDistanceCard distanceMeters={0} />);
  expect(screen.getByText('현재 누적 거리')).toBeOnTheScreen();
});
