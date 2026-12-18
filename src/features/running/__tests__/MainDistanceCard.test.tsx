import React from 'react';
import { screen } from '@testing-library/react-native';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { MainDistanceCard } from '../components/MainDistanceCard';

let mockDistance = 0;
jest.mock('../contexts/RunningContext', () => ({
  useRunning: () => ({ distance: mockDistance }),
}));

it('keeps the distance label when the live distance is under 10 m', () => {
  mockDistance = 9.6;
  renderWithProviders(<MainDistanceCard />);
  expect(screen.getByText('거리')).toBeOnTheScreen();
  expect(screen.queryByText('기록을 저장하려면 10m 이상 측정해야 해요.')).toBeNull();
});

it('displays the provided completion distance of zero', () => {
  mockDistance = 1000;
  renderWithProviders(<MainDistanceCard distanceMeters={0} />);
  expect(screen.getByText('거리')).toBeOnTheScreen();
  expect(screen.getByText('0.00')).toBeOnTheScreen();
});
