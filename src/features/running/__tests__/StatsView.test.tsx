import { screen } from '@testing-library/react-native';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { DEFAULT_RUNNING_STATS } from '../models/RunningStats';
import { StatsView } from '../screens/running/StatsView';

const mockStats = {
  ...DEFAULT_RUNNING_STATS,
  instantPace: { minutes: 5, seconds: 28, totalSeconds: 328 },
  bpm: 148 as number | undefined,
};

jest.mock('../contexts/RunningContext', () => ({
  useRunning: () => ({ elapsedTime: 1650, stats: mockStats }),
}));

it('keeps the visible and accessible units together when the metric or sensor state changes', () => {
  const view = renderWithProviders(<StatsView paceType="instant" />);
  expect(screen.getByLabelText('148 bpm')).toHaveTextContent('148 bpm');
  expect(screen.getByLabelText(`5'28"/km`)).toHaveTextContent(`5'28"/km`);

  mockStats.bpm = undefined;
  view.rerender(<StatsView paceType="average" />);
  expect(screen.getByLabelText('--')).toHaveTextContent('--');
  expect(screen.getByLabelText('--/km')).toHaveTextContent('--/km');
  expect(screen.queryByText(/bpm/)).toBeNull();
});
