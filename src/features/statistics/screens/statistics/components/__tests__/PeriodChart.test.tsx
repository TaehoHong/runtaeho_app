import React from 'react';
import { act, render, screen, within } from '@testing-library/react-native';
import { Period } from '~/features/statistics/models';
import { PeriodChart } from '~/features/statistics/screens/statistics/components/PeriodChart';
import { UI } from '~/shared/styles';
import { DateFilterTabs } from '../DateFilterTabs';
import { StatisticsSummaryCard } from '../StatisticsSummaryCard';
import { Dimensions, Platform } from 'react-native';

jest.mock('react-native-svg', () => {
  const React = require('react');
  const { Text, View } = require('react-native');

  const createMock = (testID: string, Component = View) => {
    const MockComponent = ({ children, ...props }: { children?: React.ReactNode }) =>
      React.createElement(Component, { ...props, testID }, children);

    MockComponent.displayName = `Mock${testID}`;
    return MockComponent;
  };

  return {
    __esModule: true,
    default: createMock('period-chart-svg'),
    Svg: createMock('period-chart-svg'),
    Line: createMock('period-chart-line'),
    Path: createMock('period-chart-path'),
    Circle: createMock('period-chart-circle'),
    Text: createMock('period-chart-text', Text),
  };
});

describe('PeriodChart', () => {
  it('uses the same solid two-point shadow for the period tabs, summary and chart', () => {
    const surface = {
      backgroundColor: '#FFFFFF',
      borderRadius: 8,
      boxShadow: '0px 2px 0px #EDEDED',
    };
    render(<DateFilterTabs selected={Period.WEEK} onSelect={jest.fn()} />);
    expect(screen.root).toHaveStyle(surface);
    render(<StatisticsSummaryCard totalDistance={5120} averagePace={300} runCount={1} />);
    expect(screen.root).toHaveStyle({ ...surface, padding: 16, marginHorizontal: 20 });
    render(<PeriodChart data={[]} period={Period.WEEK} isEmpty />);
    expect(screen.root).toHaveStyle({ ...surface, marginVertical: 16, marginHorizontal: 20 });
  });

  const originalPlatformOS = Platform.OS;

  afterEach(() => {
    jest.useRealTimers();
    Object.defineProperty(Platform, 'OS', { configurable: true, value: originalPlatformOS });
  });

  it.each(['ios', 'android'] as const)(
    'uses bundled Pretendard for %s date and axis numbers',
    (platform) => {
      Object.defineProperty(Platform, 'OS', { configurable: true, value: platform });
      render(
        <PeriodChart
          data={[]}
          period={Period.MONTH}
          isEmpty={true}
          referenceDate={new Date('2026-06-01T00:00:00.000Z')}
        />,
      );

      expect(screen.getByText('2026년 6월')).toHaveStyle({
        fontFamily: 'Pretendard-SemiBold',
        fontWeight: 'normal',
        fontSize: 18,
      });
      expect(screen.getByText('0.0')).toHaveProp('fontFamily', 'Pretendard-Medium');
      expect(screen.getByText('0.0')).toHaveProp('fontWeight', 'normal');
      expect(screen.getByText('0.0')).toHaveProp('fontSize', 10);
    },
  );

  it('renders the chart at the compact statistics height', () => {
    render(
      <PeriodChart
        data={[]}
        period={Period.MONTH}
        isEmpty={true}
        referenceDate={new Date('2026-06-01T00:00:00.000Z')}
      />,
    );

    expect(screen.getByTestId('period-chart-svg')).toHaveProp('height', 210);
  });

  it.each([
    ['2024-02', 29],
    ['2026-04', 30],
  ] as const)(
    'centers labels over their bars in %s and leaves space for the last day',
    (month, lastDay) => {
      const original = Dimensions.get('window');
      try {
        act(() => Dimensions.set({ window: { ...original, width: 390 } }));
        render(
          <PeriodChart
            period={Period.MONTH}
            referenceDate={new Date(`${month}-01T12:00:00`)}
            data={[
              {
                datetime: `${month}-25`,
                distance: 3000,
                durationSec: 1200,
                paceSec: 0.4,
                speed: 9,
                calories: 0,
              },
            ]}
            showTrendComparison={false}
          />,
        );
        const bar = screen.getByTestId('period-chart-path').props.d as string;
        const edges = Array.from(bar.matchAll(/[ML] ([\d.]+),/g), (match) => Number(match[1]));
        expect(screen.getByText('25').props.x).toBeCloseTo(
          (edges[0]! + edges[edges.length - 1]!) / 2,
        );
        const previous = screen.queryByText('28') ?? screen.getByText('25');
        expect(screen.getByText(String(lastDay)).props.x - previous.props.x).toBeGreaterThanOrEqual(
          14,
        );
      } finally {
        act(() => Dimensions.set({ window: original }));
      }
    },
  );

  it('keeps trend comparison UI hidden when current and comparison data are empty', () => {
    render(
      <PeriodChart
        data={[]}
        comparisonData={[]}
        period={Period.MONTH}
        isEmpty={true}
        referenceDate={new Date('2026-06-01T00:00:00.000Z')}
      />,
    );

    expect(screen.queryByText('이번 누적')).toBeNull();
    expect(screen.queryByText('직전 누적')).toBeNull();
    expect(screen.queryByText('누적 km')).toBeNull();
  });

  it('renders cumulative trend lines and the right-axis label without explanatory legend text', () => {
    render(
      <PeriodChart
        data={[
          {
            datetime: '2026-06-01T00:00:00.000Z',
            distance: 3000,
            durationSec: 1200,
            paceSec: 0.4,
            speed: 9,
            calories: 0,
          },
          {
            datetime: '2026-06-04T00:00:00.000Z',
            distance: 5000,
            durationSec: 1800,
            paceSec: 0.36,
            speed: 10,
            calories: 0,
          },
        ]}
        comparisonData={[
          {
            datetime: '2026-05-01T00:00:00.000Z',
            distance: 2000,
            durationSec: 900,
            paceSec: 0.45,
            speed: 8,
            calories: 0,
          },
          {
            datetime: '2026-05-04T00:00:00.000Z',
            distance: 4000,
            durationSec: 1600,
            paceSec: 0.4,
            speed: 9,
            calories: 0,
          },
        ]}
        period={Period.MONTH}
        isEmpty={false}
        referenceDate={new Date('2026-06-01T00:00:00.000Z')}
      />,
    );

    expect(screen.queryByText(/막대:/)).toBeNull();
    expect(screen.queryByText(/선:/)).toBeNull();
    expect(screen.queryByText('일별 거리')).toBeNull();
    expect(screen.queryByText('이번 누적')).toBeNull();
    expect(screen.queryByText('직전 누적')).toBeNull();
    expect(screen.getByText('누적 km')).toBeTruthy();
    expect(screen.getAllByTestId('period-chart-path').length).toBeGreaterThanOrEqual(4);
  });

  it('renders both cumulative trend lines as dashed paths', () => {
    render(
      <PeriodChart
        data={[
          {
            datetime: '2026-06-01T00:00:00.000Z',
            distance: 3000,
            durationSec: 1200,
            paceSec: 0.4,
            speed: 9,
            calories: 0,
          },
          {
            datetime: '2026-06-04T00:00:00.000Z',
            distance: 5000,
            durationSec: 1800,
            paceSec: 0.36,
            speed: 10,
            calories: 0,
          },
        ]}
        comparisonData={[
          {
            datetime: '2026-05-01T00:00:00.000Z',
            distance: 2000,
            durationSec: 900,
            paceSec: 0.45,
            speed: 8,
            calories: 0,
          },
          {
            datetime: '2026-05-04T00:00:00.000Z',
            distance: 4000,
            durationSec: 1600,
            paceSec: 0.4,
            speed: 9,
            calories: 0,
          },
        ]}
        period={Period.MONTH}
        isEmpty={false}
        referenceDate={new Date('2026-06-01T00:00:00.000Z')}
      />,
    );

    const dashedPaths = screen
      .getAllByTestId('period-chart-path')
      .filter((path) => path.props.strokeDasharray === '6 5');

    expect(dashedPaths).toHaveLength(2);
  });

  it('groups the month and days on the left and keeps the difference on the same row', () => {
    render(
      <PeriodChart
        data={[
          {
            datetime: '2026-12-21T00:00:00.000Z',
            distance: 18000,
            durationSec: 2400,
            paceSec: 0.34,
            speed: 10,
            calories: 0,
          },
        ]}
        comparisonData={[
          {
            datetime: '2026-12-14T00:00:00.000Z',
            distance: 2000,
            durationSec: 900,
            paceSec: 0.45,
            speed: 8,
            calories: 0,
          },
        ]}
        period={Period.WEEK}
        isEmpty={false}
        referenceDate={new Date('2026-12-25T00:00:00.000Z')}
      />,
    );

    const heading = screen.getByTestId('period-chart-heading');
    expect(heading).toHaveStyle({ flexDirection: 'row', left: 16, right: 56, gap: 5 });
    const row = within(heading);
    expect(row.getByText('12월')).toBeVisible();
    const range = row.getByText('21~27일');
    const delta = row.getByText('+16 km');
    expect(delta).toHaveStyle({ marginLeft: 'auto', textAlign: 'right' });
    expect(range).toHaveProp('numberOfLines', 1);
    expect(delta).toHaveProp('numberOfLines', 1);
    expect(screen.getByText('누적 km')).toHaveProp('textAnchor', 'end');
  });

  it('extends the current period cumulative trend line to today when there are no runs today', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-06-25T12:00:00.000+09:00'));

    render(
      <PeriodChart
        data={[
          {
            datetime: '2026-06-22T20:13:00.000+09:00',
            distance: 6100,
            durationSec: 1985,
            paceSec: 0.33,
            speed: 10,
            calories: 0,
          },
          {
            datetime: '2026-06-24T19:34:00.000+09:00',
            distance: 20050,
            durationSec: 6713,
            paceSec: 0.33,
            speed: 10,
            calories: 0,
          },
        ]}
        comparisonData={[
          {
            datetime: '2026-06-15T20:13:00.000+09:00',
            distance: 6100,
            durationSec: 1985,
            paceSec: 0.33,
            speed: 10,
            calories: 0,
          },
        ]}
        period={Period.WEEK}
        isEmpty={false}
        referenceDate={new Date('2026-06-25T00:00:00.000+09:00')}
      />,
    );

    const currentTrendPath = screen
      .getAllByTestId('period-chart-path')
      .find((path) => path.props.stroke === UI.accent && path.props.fill === 'none');

    expect(currentTrendPath?.props.d.match(/\bL\b/g)).toHaveLength(2);
  });

  it('hides trend comparison UI when trend comparison is disabled', () => {
    render(
      <PeriodChart
        data={[
          {
            datetime: '2026-06-01T00:00:00.000Z',
            distance: 3000,
            durationSec: 1200,
            paceSec: 0.4,
            speed: 9,
            calories: 0,
          },
        ]}
        comparisonData={[
          {
            datetime: '2026-05-01T00:00:00.000Z',
            distance: 2000,
            durationSec: 900,
            paceSec: 0.45,
            speed: 8,
            calories: 0,
          },
        ]}
        showTrendComparison={false}
        period={Period.MONTH}
        isEmpty={false}
        referenceDate={new Date('2026-06-01T00:00:00.000Z')}
      />,
    );

    expect(screen.queryByText('이번 누적')).toBeNull();
    expect(screen.queryByText('직전 누적')).toBeNull();
    expect(screen.queryByText('누적 km')).toBeNull();
    expect(screen.queryByText('+1 km')).toBeNull();
    expect(screen.getAllByTestId('period-chart-path')).toHaveLength(1);
  });

  it('does not render trend comparison controls inside the chart card', () => {
    render(
      <PeriodChart
        data={[
          {
            datetime: '2026-06-01T00:00:00.000Z',
            distance: 3000,
            durationSec: 1200,
            paceSec: 0.4,
            speed: 9,
            calories: 0,
          },
        ]}
        comparisonData={[
          {
            datetime: '2026-05-01T00:00:00.000Z',
            distance: 2000,
            durationSec: 900,
            paceSec: 0.45,
            speed: 8,
            calories: 0,
          },
        ]}
        showTrendComparison={true}
        period={Period.MONTH}
        isEmpty={false}
        referenceDate={new Date('2026-06-01T00:00:00.000Z')}
      />,
    );

    expect(screen.queryByTestId('trend-comparison-switch')).toBeNull();
    expect(screen.queryByText('추세')).toBeNull();
  });

  it('omits the previous cumulative line when comparison data is empty', () => {
    render(
      <PeriodChart
        data={[
          {
            datetime: '2026-06-01T00:00:00.000Z',
            distance: 3000,
            durationSec: 1200,
            paceSec: 0.4,
            speed: 9,
            calories: 0,
          },
        ]}
        comparisonData={[]}
        period={Period.MONTH}
        isEmpty={false}
        referenceDate={new Date('2026-06-01T00:00:00.000Z')}
      />,
    );

    expect(screen.queryByText('이번 누적')).toBeNull();
    expect(screen.queryByText('직전 누적')).toBeNull();
    expect(screen.getAllByTestId('period-chart-path').length).toBeGreaterThanOrEqual(2);
  });

  it.each([
    [Period.MONTH, 5000, '+2 km', '2026년 6월'],
    [Period.YEAR, 1200, '-1.8 km', '2026년'],
  ] as const)('aligns the difference with the %s title', (period, distance, expected, title) => {
    render(
      <PeriodChart
        data={[
          {
            datetime: '2026-06-01T00:00:00.000Z',
            distance,
            durationSec: 1800,
            paceSec: 0.36,
            speed: 10,
            calories: 0,
          },
        ]}
        comparisonData={[
          {
            datetime: '2026-05-01T00:00:00.000Z',
            distance: 3000,
            durationSec: 1200,
            paceSec: 0.4,
            speed: 9,
            calories: 0,
          },
        ]}
        period={period}
        isEmpty={false}
        referenceDate={new Date('2026-06-01T00:00:00.000Z')}
      />,
    );

    const row = within(screen.getByTestId('period-chart-heading'));
    expect(row.getByText(title)).toBeVisible();
    expect(row.getByText(expected)).toHaveStyle({ marginLeft: 'auto' });
  });
});
