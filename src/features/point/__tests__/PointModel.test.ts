import {
  PointFilter,
  createPointHistoryViewModel,
  filterPointHistories,
  getIsEarnedFromFilter,
  type PointHistory,
  type PointHistoryViewModel,
} from '~/features/point/models/Point';

describe('Point model', () => {
  const histories: PointHistoryViewModel[] = [
    {
      id: 1,
      isPositive: true,
      title: '적립',
      point: 100,
      date: new Date('2026-01-01T10:00:00.000Z'),
      formattedPoint: '+100P',
      formattedDate: '2026.01.01 19:00',
    },
    {
      id: 2,
      isPositive: false,
      title: '사용',
      point: 50,
      date: new Date('2026-01-02T10:00:00.000Z'),
      formattedPoint: '-50P',
      formattedDate: '2026.01.02 19:00',
    },
  ];

  it('POINT-MODEL-001 filters earned/spent/all histories', () => {
    expect(filterPointHistories(histories, PointFilter.ALL)).toHaveLength(2);
    expect(filterPointHistories(histories, PointFilter.EARNED)).toEqual([histories[0]]);
    expect(filterPointHistories(histories, PointFilter.SPENT)).toEqual([histories[1]]);
  });

  it('maps filter to isEarned query parameter', () => {
    expect(getIsEarnedFromFilter(PointFilter.EARNED)).toBe(true);
    expect(getIsEarnedFromFilter(PointFilter.SPENT)).toBe(false);
    expect(getIsEarnedFromFilter(PointFilter.ALL)).toBeUndefined();
  });

  it('creates point history view model with formatted values', () => {
    const source: PointHistory = {
      id: 4,
      point: -1500,
      pointType: '아이템 구매',
      createdTimestamp: 1760100000,
    };

    const viewModel = createPointHistoryViewModel(source);

    expect(viewModel.id).toBe(4);
    expect(viewModel.isPositive).toBe(false);
    expect(viewModel.point).toBe(1500);
    expect(viewModel.formattedPoint).toBe('-1500P');
    expect(viewModel.date.getTime()).toBe(source.createdTimestamp * 1000);
  });
});
