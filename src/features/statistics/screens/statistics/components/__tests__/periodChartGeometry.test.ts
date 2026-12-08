import { Period, type ChartDataPoint } from '../../../../models/types';
import { buildCumulativeTrend } from '../periodChartGeometry';

function point(datetime: string, distance: number): ChartDataPoint {
  return { datetime, distance, durationSec: 100, paceSec: 300, speed: 12, calories: 0 };
}

it('positions leap February and its 31-day comparison month on their own axes', () => {
  const current = buildCumulativeTrend(
    [point('2024-02-29', 1500), point('2024-02-15', 2000)],
    new Date(2024, 1, 29),
    Period.MONTH,
  );
  const previous = buildCumulativeTrend(
    [point('2024-01-15', 1000)],
    new Date(2024, 0, 31),
    Period.MONTH,
  );

  expect(current).toEqual([
    { ratio: 0.5, distanceKm: 2 },
    { ratio: 1, distanceKm: 3.5 },
  ]);
  expect(previous).toEqual([{ ratio: 14 / 30, distanceKm: 1 }]);
});

it('extends the current leap-month trend to today without adding distance', () => {
  const trend = buildCumulativeTrend(
    [point('2024-02-15', 2000)],
    new Date(2024, 1, 20),
    Period.MONTH,
    new Date(2024, 1, 29),
  );

  expect(trend).toEqual([
    { ratio: 0.5, distanceKm: 2 },
    { ratio: 1, distanceKm: 2 },
  ]);
});
