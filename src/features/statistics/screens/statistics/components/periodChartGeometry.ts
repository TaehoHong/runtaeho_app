import { getLastDayOfPeriod, getStartOfWeek, parseChartDate } from '../../../models/dateHelpers';
import { Period, type ChartDataPoint } from '../../../models/types';

export function getMonthDayRatio(day: number, monthDays: number): number {
  return monthDays <= 1 ? 0 : (day - 1) / (monthDays - 1);
}

export function getPeriodDateRatio(date: Date, period: Period, monthDays: number): number {
  switch (period) {
    case Period.WEEK:
      return ((date.getDay() + 6) % 7) / 6;
    case Period.MONTH:
      return getMonthDayRatio(date.getDate(), monthDays);
    case Period.YEAR:
      return date.getMonth() / 11;
  }
}

function calendarDayTime(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function isDateInPeriod(date: Date, referenceDate: Date, period: Period) {
  switch (period) {
    case Period.WEEK:
      return getStartOfWeek(date).getTime() === getStartOfWeek(referenceDate).getTime();
    case Period.MONTH:
      return (
        date.getFullYear() === referenceDate.getFullYear() &&
        date.getMonth() === referenceDate.getMonth()
      );
    case Period.YEAR:
      return date.getFullYear() === referenceDate.getFullYear();
  }
}

export function buildCumulativeTrend(
  points: ChartDataPoint[],
  referenceDate: Date,
  period: Period,
  extendToDate?: Date,
) {
  const sortedPoints = points
    .map((point) => ({ date: parseChartDate(point.datetime), distanceMeters: point.distance }))
    .sort((left, right) => left.date.getTime() - right.date.getTime());
  const monthDays = getLastDayOfPeriod(referenceDate, Period.MONTH);
  let distanceKm = 0;
  const trend = sortedPoints.map((point) => {
    distanceKm += point.distanceMeters / 1000;
    return { ratio: getPeriodDateRatio(point.date, period, monthDays), distanceKm };
  });

  const lastDataPoint = sortedPoints[sortedPoints.length - 1];
  const lastTrendPoint = trend[trend.length - 1];
  if (
    !extendToDate ||
    !lastDataPoint ||
    !lastTrendPoint ||
    !isDateInPeriod(extendToDate, referenceDate, period)
  ) {
    return trend;
  }

  const ratio = getPeriodDateRatio(extendToDate, period, monthDays);
  if (
    calendarDayTime(lastDataPoint.date) < calendarDayTime(extendToDate) &&
    ratio > lastTrendPoint.ratio
  ) {
    trend.push({ ratio, distanceKm: lastTrendPoint.distanceKm });
  }
  return trend;
}
