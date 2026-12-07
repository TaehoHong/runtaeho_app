import React from 'react';
import { screen } from '@testing-library/react-native';
import { RunningTrackingPanel } from '~/features/running/screens/running/RunningTrackingPanel';
import { renderWithProviders } from '~/test-utils/renderWithProviders';

const mockUseBottomActionOffset = jest.fn();
const mockPauseRunning = jest.fn();
const mockResumeRunning = jest.fn();
const mockEndRunning = jest.fn();

jest.mock('~/shared/hooks', () => ({
  useBottomActionOffset: (baseOffset: number) => mockUseBottomActionOffset(baseOffset),
}));

jest.mock('~/features/running/contexts/RunningContext', () => ({
  useRunning: () => ({
    pauseRunning: () => mockPauseRunning(),
    resumeRunning: () => mockResumeRunning(),
    endRunning: () => mockEndRunning(),
  }),
}));

jest.mock('~/features/running/screens/running/StatsView', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    StatsView: ({ paceType }: { paceType: string }) => React.createElement(View, { testID: `stats-${paceType}` }),
  };
});

jest.mock('~/features/running/components/MainDistanceCard', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    MainDistanceCard: () => React.createElement(View, { testID: 'mock-distance-card' }),
  };
});

jest.mock('~/features/running/screens/running/PauseButton', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    PauseButton: () => React.createElement(View, { testID: 'mock-pause-button' }),
  };
});

jest.mock('~/features/running/screens/running/PlayButton', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    PlayButton: () => React.createElement(View, { testID: 'mock-play-button' }),
  };
});

jest.mock('~/features/running/screens/running/StopButton', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    StopButton: () => React.createElement(View, { testID: 'mock-stop-button' }),
  };
});

describe('Running control panel layout alignment', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseBottomActionOffset.mockReturnValue(74);
  });

  it('aligns container and stats spacing between running and paused states', () => {
    renderWithProviders(
      <>
        <RunningTrackingPanel phase="active" onStop={jest.fn()} />
        <RunningTrackingPanel phase="paused" onStop={jest.fn()} />
      </>
    );

    expect(screen.getByTestId('running-active-container')).toHaveStyle({
      flex: 1,
      paddingTop: 16,
      paddingHorizontal: 16,
    });
    expect(screen.getByTestId('running-paused-container')).toHaveStyle({
      flex: 1,
      paddingTop: 16,
      paddingHorizontal: 16,
    });
    expect(screen.getByTestId('running-active-stats-section')).toHaveStyle({ marginBottom: 16 });
    expect(screen.getByTestId('running-paused-stats-section')).toHaveStyle({ marginBottom: 16 });
  });

  it('uses instant pace and pause while running, then average pace and resume when paused', () => {
    const view = renderWithProviders(<RunningTrackingPanel phase="active" onStop={jest.fn()} />);
    expect(screen.getByTestId('stats-instant')).toBeOnTheScreen();
    expect(screen.getByTestId('mock-pause-button')).toBeOnTheScreen();
    expect(screen.queryByTestId('mock-play-button')).toBeNull();

    view.rerender(<RunningTrackingPanel phase="paused" onStop={jest.fn()} />);
    expect(screen.getByTestId('stats-average')).toBeOnTheScreen();
    expect(screen.getByTestId('mock-play-button')).toBeOnTheScreen();
    expect(screen.queryByTestId('mock-pause-button')).toBeNull();
    expect(screen.getByTestId('mock-stop-button')).toBeOnTheScreen();
  });

  it('uses absolute button layout and consistent bottom offset policy in both states', () => {
    renderWithProviders(
      <>
        <RunningTrackingPanel phase="active" onStop={jest.fn()} />
        <RunningTrackingPanel phase="paused" onStop={jest.fn()} />
      </>
    );

    expect(screen.getByTestId('running-active-button-container')).toHaveStyle({
      position: 'absolute',
      left: 58,
      right: 58,
      justifyContent: 'space-between',
      bottom: 74,
    });
    expect(screen.getByTestId('running-paused-button-container')).toHaveStyle({
      position: 'absolute',
      left: 58,
      right: 58,
      justifyContent: 'space-between',
      bottom: 74,
    });

    expect(mockUseBottomActionOffset).toHaveBeenCalled();
    expect(mockUseBottomActionOffset.mock.calls.every(([baseOffset]) => baseOffset === 42)).toBe(true);
  });
});
