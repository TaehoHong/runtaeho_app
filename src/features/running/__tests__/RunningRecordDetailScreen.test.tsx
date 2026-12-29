import React from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { i18n } from '~/i18n';
import { getSessionSnapshot, useAuthStore } from '~/features/auth/stores/authStore';
import { useShareStore } from '~/features/share/stores/shareStore';
import { useShareEntryTransitionStore } from '~/features/share/stores/shareEntryTransitionStore';
import type { RunningRecord } from '~/features/running/models';
import type { RunningRecordItemResponse } from '~/features/running/api/runningApi';
import { RunningRecordDetailScreen } from '../screens/runningRecordDetail/RunningRecordDetailScreen';
import { ShoeChangeBottomSheet } from '../screens/runningRecordDetail/ShoeChangeBottomSheet';
import { renderWithProviders } from '~/test-utils/renderWithProviders';

const mockRouteParamsContext = React.createContext({ id: '101' });
let mockShouldThrowMap = false;
const mockMapViewProps = jest.fn();
const mockUseGetRunningRecord = jest.fn();
const mockUseGetRunningRecordItems = jest.fn();
const mockUseUpdateRunningRecordShoe = jest.fn();
const mockUseShoeList = jest.fn();

interface TestNode {
  props: {
    style?: StyleProp<ViewStyle>;
  };
  parent: TestNode | null;
}

const findHeaderContainer = (node: TestNode): TestNode | null => {
  let current: TestNode | null = node;

  while (current) {
    const style = StyleSheet.flatten(current.props.style);
    if (style?.flexDirection === 'row' && style?.justifyContent === 'space-between') {
      return current;
    }

    current = current.parent;
  }

  return null;
};

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => () => void) => require('react').useEffect(effect, [effect]),
  router: {
    back: jest.fn(),
    push: jest.fn(),
  },
  useLocalSearchParams: () => require('react').useContext(mockRouteParamsContext),
}));

jest.mock('~/features/ads/AdBanner', () => ({
  AdBanner: ({ visible = true }) => {
    const { View } = require('react-native');
    return visible ? <View testID="ad-banner" /> : null;
  },
}));

jest.mock('react-native-maps', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    __esModule: true,
    default: ({ children, ...props }: { children?: React.ReactNode }) => {
      if (mockShouldThrowMap) throw new Error('Map unavailable');
      mockMapViewProps(props);
      return React.createElement(View, null, children);
    },
    Marker: ({ children }: { children?: React.ReactNode }) =>
      React.createElement(View, null, children),
    Polyline: () => null,
    PROVIDER_GOOGLE: 'google',
  };
});

jest.mock('~/features/running/queries/runningQueries', () => ({
  useGetRunningRecord: (...args: unknown[]) => mockUseGetRunningRecord(...args),
  useGetRunningRecordItems: (...args: unknown[]) => mockUseGetRunningRecordItems(...args),
  useUpdateRunningRecordShoe: (...args: unknown[]) => mockUseUpdateRunningRecordShoe(...args),
}));

jest.mock('~/features/shoes/hooks/useActiveShoeChoices', () => ({
  useActiveShoeChoices: () => mockUseShoeList(),
}));

jest.mock('~/features/running/components/ShoeSnapCarousel', () => ({
  ShoeSnapCarousel: ({
    shoes,
    onShoeSelect,
  }: {
    shoes: { id: number; model: string }[];
    onShoeSelect: (id: number) => void;
  }) => {
    const { Text } = require('react-native');
    return shoes.map(({ id, model }) => (
      <Text key={id} onPress={() => onShoeSelect(id)}>
        {model}
      </Text>
    ));
  },
}));

const baseRecord: RunningRecord = {
  id: 101,
  shoeId: null,
  connectedShoe: null,
  distance: 5000,
  steps: 5000,
  cadence: 170,
  heartRate: 145,
  calorie: 300,
  durationSec: 1500,
  startTimestamp: 1735689600,
};

const routeItem: RunningRecordItemResponse = {
  distance: 0,
  durationSec: 0,
  cadence: 0,
  heartRate: 0,
  minHeartRate: 0,
  maxHeartRate: 0,
  orderIndex: 0,
  startTimeStamp: 0,
  endTimeStamp: 0,
  gpsPoints: [
    { latitude: 37.5665, longitude: 126.978, timestampMs: 1735689600000, speed: 0, altitude: 0 },
    { latitude: 37.567, longitude: 126.979, timestampMs: 1735689660000, speed: 0, altitude: 0 },
  ],
};
const routeItems = [routeItem];

describe('RunningRecordDetailScreen', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    mockShouldThrowMap = false;
    useShareStore.setState({ shareData: null });
    useShareEntryTransitionStore.getState().endEntryTransition();
    await i18n.changeLanguage('ko');

    mockUseGetRunningRecord.mockReturnValue({
      isLoading: false,
      isError: false,
      data: baseRecord,
    });
    mockUseGetRunningRecordItems.mockReturnValue({
      isSuccess: true,
      data: routeItems,
    });
    mockUseUpdateRunningRecordShoe.mockReturnValue({
      mutateAsync: jest.fn(),
      isPending: false,
      isError: false,
      reset: jest.fn(),
    });
    mockUseShoeList.mockReturnValue({
      shoes: [],
      isLoadingShoes: false,
      hasError: false,
    });
  });

  it('keeps the detail usable after a native map render error and retries a different cached record', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      mockShouldThrowMap = true;
      const view = renderWithProviders(
        <mockRouteParamsContext.Provider value={{ id: '101' }}>
          <RunningRecordDetailScreen />
        </mockRouteParamsContext.Provider>,
      );

      expect(screen.getByText('러닝 기록')).toBeOnTheScreen();
      expect(screen.getByText('연결된 신발이 없어요')).toBeOnTheScreen();
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('Map render failed'));

      mockShouldThrowMap = false;
      mockUseGetRunningRecord.mockReturnValue({ data: { ...baseRecord, id: 102 } });
      mockUseGetRunningRecordItems.mockReturnValue({
        isSuccess: true,
        data: [
          {
            ...routeItem,
            gpsPoints: [
              { latitude: 35, longitude: 129, timestampMs: 1735689600000, speed: 0, altitude: 0 },
              { latitude: 36, longitude: 130, timestampMs: 1735689660000, speed: 0, altitude: 0 },
            ],
          },
        ],
      });
      view.rerender(
        <mockRouteParamsContext.Provider value={{ id: '102' }}>
          <RunningRecordDetailScreen />
        </mockRouteParamsContext.Provider>,
      );

      await waitFor(() =>
        expect(mockMapViewProps).toHaveBeenLastCalledWith(
          expect.objectContaining({
            initialRegion: expect.objectContaining({ latitude: 35.5, longitude: 129.5 }),
          }),
        ),
      );
    } finally {
      warn.mockRestore();
      error.mockRestore();
    }
  });

  it('hides the detail banner while the shoe picker is open', () => {
    renderWithProviders(<RunningRecordDetailScreen />);
    expect(screen.getByTestId('ad-banner')).toBeVisible();
    fireEvent.press(screen.getByText('신발 선택'));
    expect(screen.queryByTestId('ad-banner', { includeHiddenElements: true })).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: '닫기' }));
    expect(screen.getByTestId('ad-banner')).toBeVisible();
  });

  it('keeps the shoe sheet open on failure and closes it after a successful retry', async () => {
    const retry = jest
      .fn()
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValueOnce(baseRecord);
    mockUseUpdateRunningRecordShoe.mockReturnValue({ mutateAsync: retry, reset: jest.fn() });
    mockUseShoeList.mockReturnValue({
      shoes: [
        { id: 9, brand: 'Test', model: 'Daily', isEnabled: true },
        { id: 10, brand: 'Test', model: 'Archived', isEnabled: false },
      ],
    });
    const view = renderWithProviders(<RunningRecordDetailScreen />);

    fireEvent.press(screen.getByText('신발 선택'));
    expect(screen.queryByText('Archived')).toBeNull();
    fireEvent.press(screen.getByText('Daily'));
    fireEvent.press(screen.getByText('변경하기'));
    await waitFor(() =>
      expect(retry).toHaveBeenLastCalledWith({
        runningRecordId: 101,
        shoeId: 9,
        session: getSessionSnapshot(),
      }),
    );
    mockUseUpdateRunningRecordShoe.mockReturnValue({
      mutateAsync: retry,
      reset: jest.fn(),
      isError: true,
    });
    view.rerender(<RunningRecordDetailScreen />);
    expect(screen.getByText('연결 신발을 변경하지 못했어요. 다시 시도해주세요.')).toBeOnTheScreen();

    fireEvent.press(screen.getByText('변경하기'));
    await waitFor(() => expect(screen.queryByText('연결 신발 변경')).toBeNull());
    expect(retry).toHaveBeenCalledTimes(2);
  });

  const dailyShoe = { id: 9, brand: 'Test', model: 'Daily', isEnabled: true };
  const tempoShoe = { id: 10, brand: 'Test', model: 'Tempo', isEnabled: true };

  it.each([
    ['the selected shoe is archived', { shoes: [{ ...dailyShoe, isEnabled: false }, tempoShoe] }],
    ['the selected shoe is removed', { shoes: [tempoShoe] }],
    ['the list becomes empty', { shoes: [] }],
    ['loading restarts with cached shoes', { shoes: [dailyShoe], isLoadingShoes: true }],
  ])('disables saving when %s', async (_condition, nextList) => {
    const mutateAsync = jest.fn().mockResolvedValue(baseRecord);
    mockUseUpdateRunningRecordShoe.mockReturnValue({ mutateAsync, reset: jest.fn() });
    mockUseShoeList.mockReturnValue({ shoes: [dailyShoe, tempoShoe] });
    const view = renderWithProviders(<RunningRecordDetailScreen />);
    fireEvent.press(screen.getByText('신발 선택'));
    fireEvent.press(screen.getByText('Daily'));
    expect(screen.getByText('변경하기')).toBeEnabled();

    mockUseShoeList.mockReturnValue(nextList);
    view.rerender(<RunningRecordDetailScreen />);
    expect(screen.getByText('변경하기')).toBeDisabled();

    const sheet = screen.UNSAFE_getByType(ShoeChangeBottomSheet);
    await act(async () => {
      await sheet.props.onSave();
    });
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('retries a failed shoe lookup without saving a cached selection, then restores the save action', async () => {
    const retry = jest.fn();
    const mutateAsync = jest.fn();
    mockUseUpdateRunningRecordShoe.mockReturnValue({ mutateAsync, reset: jest.fn() });
    mockUseShoeList.mockReturnValue({ shoes: [dailyShoe] });
    const view = renderWithProviders(<RunningRecordDetailScreen />);
    fireEvent.press(screen.getByText('신발 선택'));
    fireEvent.press(screen.getByText('Daily'));

    mockUseShoeList.mockReturnValue({ shoes: [dailyShoe], hasError: true, retry });
    view.rerender(<RunningRecordDetailScreen />);
    expect(screen.queryByText('변경하기')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: '다시 시도' }));
    expect(retry).toHaveBeenCalledTimes(1);
    await act(async () => {
      await screen.UNSAFE_getByType(ShoeChangeBottomSheet).props.onSave();
    });
    expect(mutateAsync).not.toHaveBeenCalled();

    mockUseShoeList.mockReturnValue({ shoes: [dailyShoe] });
    view.rerender(<RunningRecordDetailScreen />);
    expect(screen.queryByText('다시 시도')).toBeNull();
    expect(screen.getByRole('button', { name: '변경하기' })).toBeEnabled();
  });

  it('submits only once when save is pressed again before pending renders', async () => {
    let finishSave!: (record: RunningRecord) => void;
    const mutateAsync = jest.fn(
      () =>
        new Promise<RunningRecord>((resolve) => {
          finishSave = resolve;
        }),
    );
    mockUseUpdateRunningRecordShoe.mockReturnValue({ mutateAsync, reset: jest.fn() });
    mockUseShoeList.mockReturnValue({
      shoes: [{ id: 9, brand: 'Test', model: 'Daily', isEnabled: true }],
    });
    renderWithProviders(<RunningRecordDetailScreen />);
    fireEvent.press(screen.getByText('신발 선택'));
    fireEvent.press(screen.getByText('Daily'));
    const save = screen.getByText('변경하기');

    act(() => {
      fireEvent.press(save);
      fireEvent.press(save);
    });

    expect(mutateAsync).toHaveBeenCalledTimes(1);
    await act(async () => {
      finishSave(baseRecord);
    });
    expect(screen.queryByText('연결 신발 변경')).toBeNull();
  });

  it('restarts the shoe sheet for the next record and ignores the earlier save completion', async () => {
    let finishFirstSave!: (record: RunningRecord) => void;
    const mutateAsync = jest
      .fn()
      .mockReturnValueOnce(
        new Promise<RunningRecord>((resolve) => {
          finishFirstSave = resolve;
        }),
      )
      .mockResolvedValueOnce({ ...baseRecord, id: 102, shoeId: 10 });
    mockUseUpdateRunningRecordShoe.mockReturnValue({ mutateAsync, reset: jest.fn() });
    mockUseShoeList.mockReturnValue({
      shoes: [
        { id: 9, brand: 'Test', model: 'Daily', isEnabled: true },
        { id: 10, brand: 'Test', model: 'Tempo', isEnabled: true },
      ],
    });
    const view = renderWithProviders(
      <mockRouteParamsContext.Provider value={{ id: '101' }}>
        <RunningRecordDetailScreen />
      </mockRouteParamsContext.Provider>,
    );
    fireEvent.press(screen.getByText('신발 선택'));
    fireEvent.press(screen.getByText('Daily'));
    fireEvent.press(screen.getByText('변경하기'));

    mockUseGetRunningRecord.mockReturnValue({ data: { ...baseRecord, id: 102 } });
    view.rerender(
      <mockRouteParamsContext.Provider value={{ id: '102' }}>
        <RunningRecordDetailScreen />
      </mockRouteParamsContext.Provider>,
    );
    expect(screen.queryByText('연결 신발 변경')).toBeNull();
    fireEvent.press(screen.getByText('신발 선택'));
    fireEvent.press(screen.getByText('변경하기'));
    expect(mutateAsync).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByText('Tempo'));

    await act(async () => {
      finishFirstSave({ ...baseRecord, shoeId: 9 });
    });
    expect(screen.getByText('연결 신발 변경')).toBeOnTheScreen();
    fireEvent.press(screen.getByText('변경하기'));
    await waitFor(() => expect(screen.queryByText('연결 신발 변경')).toBeNull());
    expect(mutateAsync.mock.calls.map(([input]) => input)).toEqual([
      { runningRecordId: 101, shoeId: 9, session: getSessionSnapshot() },
      { runningRecordId: 102, shoeId: 10, session: getSessionSnapshot() },
    ]);
  });

  it('waits for pending GPS points and opens one editor on repeated presses', async () => {
    const refetch = jest.fn().mockResolvedValue({ data: routeItems });
    mockUseGetRunningRecordItems.mockReturnValue({ isLoading: true, refetch });
    renderWithProviders(<RunningRecordDetailScreen />);
    const share = screen.getByRole('button', { name: '공유' });
    fireEvent.press(share);
    fireEvent.press(share);
    expect(router.push).not.toHaveBeenCalled();
    expect(share).toBeDisabled();
    expect(share.props.accessibilityState.busy).toBe(true);
    await waitFor(() => expect(router.push).toHaveBeenCalledTimes(1));
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(refetch).toHaveBeenCalledWith({ cancelRefetch: false });
    expect(useShareStore.getState().shareData?.locations).toHaveLength(2);
  });

  it('cancels pending sharing when the shoe picker opens and allows a new share', async () => {
    let finishRoute!: (result: { data: typeof routeItems }) => void;
    const pending = new Promise<{ data: typeof routeItems }>((resolve) => {
      finishRoute = resolve;
    });
    mockUseGetRunningRecordItems.mockReturnValue({ isLoading: true, refetch: () => pending });
    renderWithProviders(<RunningRecordDetailScreen />);
    fireEvent.press(screen.getByRole('button', { name: '공유' }));
    fireEvent.press(screen.getByText('신발 선택'));
    await act(async () => finishRoute({ data: routeItems }));

    expect(screen.getByText('연결 신발 변경')).toBeOnTheScreen();
    expect(router.push).not.toHaveBeenCalled();
    expect(useShareStore.getState().shareData).toBeNull();
    expect(useShareEntryTransitionStore.getState().isEntryTransitionActive).toBe(false);

    fireEvent.press(screen.getByRole('button', { name: '닫기' }));
    const share = screen.getByRole('button', { name: '공유' });
    expect(share).toBeEnabled();
    fireEvent.press(share);
    await waitFor(() => expect(router.push).toHaveBeenCalledTimes(1));
    expect(useShareStore.getState().shareData?.locations).toHaveLength(2);
  });

  it('allows sharing without a map when the pending route fails', async () => {
    mockUseGetRunningRecordItems.mockReturnValue({
      isLoading: true,
      refetch: async () => ({ isError: true }),
    });
    renderWithProviders(<RunningRecordDetailScreen />);
    fireEvent.press(screen.getByRole('button', { name: '공유' }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/share/editor'));
    expect(useShareStore.getState().shareData?.locations).toEqual([]);
  });

  it.each(['unmount', 'session change'])(
    'discards pending GPS results after %s',
    async (reason) => {
      const { sessionGeneration } = useAuthStore.getState();
      mockUseGetRunningRecordItems.mockReturnValue({
        isLoading: true,
        refetch: async () => ({ data: routeItems }),
      });
      const view = renderWithProviders(<RunningRecordDetailScreen />);
      try {
        fireEvent.press(screen.getByRole('button', { name: '공유' }));
        if (reason === 'unmount') view.unmount();
        else useAuthStore.setState({ sessionGeneration: sessionGeneration + 1 });
        await act(async () => {});
        expect(useShareStore.getState().shareData).toBeNull();
        expect(router.push).not.toHaveBeenCalled();
      } finally {
        useAuthStore.setState({ sessionGeneration });
      }
    },
  );

  it('prepares the share payload and transition before navigating to the editor', () => {
    const push = jest.mocked(router.push);
    push.mockImplementation(() => {
      expect(useShareStore.getState().shareData).toMatchObject({
        distance: 5000,
        durationSec: 1500,
        startTimestamp: '2025-01-01T00:00:00.000Z',
        earnedPoints: 50,
        locations: [
          expect.objectContaining({
            latitude: 37.5665,
            timestamp: new Date('2025-01-01T00:00:00.000Z'),
          }),
          expect.objectContaining({
            latitude: 37.567,
            timestamp: new Date('2025-01-01T00:01:00.000Z'),
          }),
        ],
      });
      expect(useShareEntryTransitionStore.getState().isEntryTransitionActive).toBe(true);
    });
    renderWithProviders(<RunningRecordDetailScreen />);

    const share = screen.getByRole('button', { name: '공유' });
    fireEvent.press(share);
    fireEvent.press(share);
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith('/share/editor');
    push.mockReset();
  });

  it('renders the route map below the header instead of overlaying the header', () => {
    renderWithProviders(<RunningRecordDetailScreen />);

    const headerTitle = screen.getByText('러닝 기록');
    const header = findHeaderContainer(headerTitle);

    expect(header).not.toBeNull();
    const headerStyle = StyleSheet.flatten(header?.props.style);

    expect(headerStyle?.position).toBeUndefined();
    expect(headerStyle?.backgroundColor).toBe('#FAFAFA');
  });

  it('forces the route map to use the light standard map style', () => {
    renderWithProviders(<RunningRecordDetailScreen />);

    expect(mockMapViewProps).toHaveBeenCalledWith(
      expect.objectContaining({
        mapType: 'standard',
        userInterfaceStyle: 'light',
      }),
    );
  });

  it('keeps legacy workout averages out of kilometer sensor rows', () => {
    mockUseGetRunningRecord.mockReturnValue({
      data: { ...baseRecord, source: 'APPLE_WATCH', heartRate: 145, cadence: 172 },
    });
    mockUseGetRunningRecordItems.mockReturnValue({
      isSuccess: true,
      data: [
        {
          distance: 2000,
          durationSec: 600,
          heartRate: 145,
          cadence: 172,
          minHeartRate: 0,
          maxHeartRate: 0,
          orderIndex: 0,
          startTimeStamp: 0,
          endTimeStamp: 600,
          gpsPoints: [],
        },
      ],
    });
    renderWithProviders(<RunningRecordDetailScreen />);
    expect(screen.getByLabelText(/1.00 km.*평균 심박 --.*케이던스 --/)).toBeTruthy();
    expect(screen.getByLabelText(/2.00 km.*평균 심박 --.*케이던스 --/)).toBeTruthy();
    expect(screen.getByLabelText('평균 심박 145 bpm')).toBeTruthy();
  });

  it.each([
    {
      variant: 'route manual',
      items: routeItems,
      recordingMethod: 'MANUAL',
      pointExclusionReason: 'MANUAL_ENTRY',
      message: '수동 입력 기록이라 포인트·리그에 반영되지 않았어요.',
    },
    {
      variant: 'no-route manual',
      items: [],
      recordingMethod: 'MANUAL',
      pointExclusionReason: 'MANUAL_ENTRY',
      message: '수동 입력 기록이라 포인트·리그에 반영되지 않았어요.',
    },
    {
      variant: 'route unknown',
      items: routeItems,
      recordingMethod: 'UNKNOWN',
      pointExclusionReason: 'RECORDING_METHOD_UNKNOWN',
      message: '기기 측정 여부를 확인할 수 없어 개인 기록으로 저장했어요.',
    },
    {
      variant: 'no-route unknown',
      items: [],
      recordingMethod: 'UNKNOWN',
      pointExclusionReason: 'RECORDING_METHOD_UNKNOWN',
      message: '기기 측정 여부를 확인할 수 없어 개인 기록으로 저장했어요.',
    },
  ] as const)(
    'shows the Health writer name and persisted reason for $variant',
    ({ items, recordingMethod, pointExclusionReason, message }) => {
      const record: RunningRecord = {
        ...baseRecord,
        source: 'HEALTH',
        sourceAppId: 'example.writer.bundle',
        sourceAppName: 'Sample Runner',
        recordingMethod,
        pointExclusionReason,
        acceptanceStatus: 'PERSONAL_ONLY',
        pointEligible: false,
        pointAwarded: false,
      };
      mockUseGetRunningRecord.mockReturnValue({ isLoading: false, isError: false, data: record });
      mockUseGetRunningRecordItems.mockReturnValue({ isSuccess: true, data: items });

      renderWithProviders(<RunningRecordDetailScreen />);

      expect(screen.getByText('건강 연동 · Sample Runner')).toBeTruthy();
      expect(screen.getByText(message)).toBeTruthy();
      expect(screen.queryByText('example.writer.bundle')).toBeNull();
      expect(screen.queryByText('기기 측정')).toBeNull();
      expect(screen.queryByText('수동 입력')).toBeNull();
      expect(screen.queryByText('측정 방식 확인 불가')).toBeNull();
    },
  );

  it.each([
    { source: 'GARMIN', label: 'Garmin' },
    { source: 'APPLE_WATCH', label: 'Apple Watch' },
    { source: 'WEAR_OS', label: 'Wear OS' },
  ] as const)(
    'shows $source as its source without inferring a recording method',
    ({ source, label }) => {
      mockUseGetRunningRecord.mockReturnValue({
        data: { ...baseRecord, source, recordingMethod: null },
      });

      renderWithProviders(<RunningRecordDetailScreen />);

      expect(screen.getByText(label)).toBeTruthy();
      expect(screen.queryByText('기기 측정')).toBeNull();
      expect(screen.queryByText('측정 방식 확인 불가')).toBeNull();
    },
  );

  it.each([null, undefined, '   '])(
    'shows Health without guessing a writer from its raw app ID when the name is %s',
    (sourceAppName) => {
      mockUseGetRunningRecord.mockReturnValue({
        data: {
          ...baseRecord,
          source: 'HEALTH',
          sourceAppId: 'com.example.watch',
          sourceAppName,
          recordingMethod: null,
        },
      });

      renderWithProviders(<RunningRecordDetailScreen />);

      expect(screen.getByText('건강 연동')).toBeTruthy();
      expect(screen.queryByText('com.example.watch')).toBeNull();
      expect(screen.queryByText('Apple Watch')).toBeNull();
      expect(screen.queryByText('기기 측정')).toBeNull();
    },
  );

  it('describes the point cutoff without claiming the record was excluded from the league', () => {
    mockUseGetRunningRecord.mockReturnValue({
      data: {
        ...baseRecord,
        source: 'HEALTH',
        recordingMethod: 'RECORDED',
        pointEligible: false,
        pointExclusionReason: 'BEFORE_POINT_CUTOFF',
        acceptanceStatus: 'ACCEPTED',
      },
    });

    renderWithProviders(<RunningRecordDetailScreen />);

    expect(screen.getByText('포인트 지급 기준 시각 이전 기록이에요.')).toBeTruthy();
    expect(screen.queryByText('기기 측정')).toBeNull();
    expect(screen.queryByText(/포인트·리그/)).toBeNull();
  });

  it('shows the persisted overlap reason without recalculating eligibility', () => {
    mockUseGetRunningRecord.mockReturnValue({
      data: {
        ...baseRecord,
        source: 'GARMIN',
        pointEligible: false,
        pointExclusionReason: 'OVERLAPPING_ACTIVITY',
      },
    });

    renderWithProviders(<RunningRecordDetailScreen />);

    expect(
      screen.getByText('이미 인정된 러닝과 시간이 겹쳐 포인트·리그에 반영되지 않았어요.'),
    ).toBeTruthy();
  });

  it.each([null, undefined, 'FUTURE_SERVER_REASON'])(
    'does not infer a missing or unknown exclusion reason %s',
    (pointExclusionReason) => {
      mockUseGetRunningRecord.mockReturnValue({
        data: {
          ...baseRecord,
          source: 'HEALTH',
          pointEligible: false,
          pointExclusionReason,
          recordingMethod: null,
        },
      });

      renderWithProviders(<RunningRecordDetailScreen />);

      expect(screen.getByText('포인트 제외 사유 정보가 없어요.')).toBeTruthy();
      expect(screen.queryByText('수동 입력 기록이라 포인트·리그에 반영되지 않았어요.')).toBeNull();
      expect(screen.queryByText('포인트 지급 기준 시각 이전 기록이에요.')).toBeNull();
      expect(
        screen.queryByText('기기 측정 여부를 확인할 수 없어 개인 기록으로 저장했어요.'),
      ).toBeNull();
    },
  );

  it.each([true, undefined])(
    'does not treat zero awarded points as an exclusion when eligibility is %s',
    (pointEligible) => {
      mockUseGetRunningRecord.mockReturnValue({
        data: {
          ...baseRecord,
          distance: 50,
          source: 'GARMIN',
          pointEligible,
          pointAwarded: false,
          pointExclusionReason: null,
        },
      });

      renderWithProviders(<RunningRecordDetailScreen />);

      expect(screen.getByText('Garmin')).toBeTruthy();
      expect(screen.queryByText('포인트 제외 사유 정보가 없어요.')).toBeNull();
      expect(
        screen.queryByText(/개인 기록으로 저장|포인트·리그에 반영|포인트 지급 기준/),
      ).toBeNull();
    },
  );

  it('preserves an explicit awarded state when legacy eligibility or reason metadata is incomplete', () => {
    mockUseGetRunningRecord.mockReturnValue({
      data: {
        ...baseRecord,
        source: 'HEALTH',
        recordingMethod: 'RECORDED',
        pointEligible: false,
        pointAwarded: true,
        pointExclusionReason: null,
      },
    });

    renderWithProviders(<RunningRecordDetailScreen />);

    expect(screen.getByText('건강 연동')).toBeTruthy();
    expect(screen.queryByText('기기 측정')).toBeNull();
    expect(screen.queryByText('포인트 제외 사유 정보가 없어요.')).toBeNull();
    expect(screen.queryByText(/개인 기록으로 저장|포인트·리그에 반영|포인트 지급 기준/)).toBeNull();
  });

  it('does not describe a pending record as reward-excluded', () => {
    const record: RunningRecord = {
      ...baseRecord,
      source: 'HEALTH',
      acceptanceStatus: 'PENDING',
      recordingMethod: 'MANUAL',
      pointEligible: false,
      pointExclusionReason: 'MANUAL_ENTRY',
      pointAwarded: false,
    };
    mockUseGetRunningRecord.mockReturnValue({ data: record });

    renderWithProviders(<RunningRecordDetailScreen />);

    expect(screen.getByText('건강 연동')).toBeTruthy();
    expect(screen.getByText('수동 입력')).toBeTruthy();
    expect(screen.queryByText('수동 입력 기록이라 포인트·리그에 반영되지 않았어요.')).toBeNull();
    expect(screen.queryByText('포인트 제외 사유 정보가 없어요.')).toBeNull();
  });

  it.each([
    { variant: 'route', items: routeItems },
    { variant: 'no route', items: [] },
  ])('keeps legacy $variant details working when provenance fields are absent', ({ items }) => {
    mockUseGetRunningRecord.mockReturnValue({ data: { ...baseRecord, source: 'LIVE' } });
    mockUseGetRunningRecordItems.mockReturnValue({ isSuccess: true, data: items });

    renderWithProviders(<RunningRecordDetailScreen />);

    expect(screen.queryByText('오늘의 러닝 거리')).toBeNull();
    expect(screen.getByText('총 시간')).toBeTruthy();
    expect(screen.queryByText(/건강 연동|가민 직접 연동|앱 기록|Apple Watch|Wear OS/)).toBeNull();
    expect(screen.queryByText('측정 방식 확인 불가')).toBeNull();
    expect(screen.queryByText('포인트 제외 사유 정보가 없어요.')).toBeNull();
  });

  it('interpolates the Health writer name and exclusion reason in Japanese', async () => {
    await i18n.changeLanguage('ja');
    mockUseGetRunningRecord.mockReturnValue({
      data: {
        ...baseRecord,
        source: 'HEALTH',
        sourceAppName: 'Sample Runner',
        pointEligible: false,
        pointExclusionReason: 'MANUAL_ENTRY',
        recordingMethod: 'MANUAL',
      },
    });
    const { unmount } = renderWithProviders(<RunningRecordDetailScreen />);

    expect(screen.getByText('ヘルスケア連携 · Sample Runner')).toBeTruthy();
    expect(
      screen.getByText('手動入力の記録のため、ポイント・リーグには反映されませんでした。'),
    ).toBeTruthy();
    unmount();
    await i18n.changeLanguage('ko');
  });

  it('renders kilometer split rows at the bottom with pace, heart rate, and cadence', () => {
    mockUseGetRunningRecordItems.mockReturnValue({
      isLoading: false,
      isError: false,
      isSuccess: true,
      data: [
        {
          distance: 600,
          durationSec: 180,
          cadence: 160,
          heartRate: 140,
          minHeartRate: 0,
          maxHeartRate: 0,
          orderIndex: 0,
          startTimeStamp: 0,
          endTimeStamp: 0,
          gpsPoints: [],
        },
        {
          distance: 400,
          durationSec: 120,
          cadence: 170,
          heartRate: 150,
          minHeartRate: 0,
          maxHeartRate: 0,
          orderIndex: 1,
          startTimeStamp: 0,
          endTimeStamp: 0,
          gpsPoints: [],
        },
        {
          distance: 360,
          durationSec: 108,
          cadence: 0,
          heartRate: 0,
          minHeartRate: 0,
          maxHeartRate: 0,
          orderIndex: 2,
          startTimeStamp: 0,
          endTimeStamp: 0,
          gpsPoints: [],
        },
      ],
    });

    const result = renderWithProviders(<RunningRecordDetailScreen />);

    expect(screen.getByText('구간 기록')).toBeTruthy();
    expect(screen.getByText('1.00 km')).toBeTruthy();
    expect(screen.getByText('0.36 km')).toBeTruthy();
    expect(screen.queryByText('마지막 0.36 km')).toBeNull();
    expect(screen.getAllByLabelText(/\/km, 평균 심박/)).toHaveLength(2);
    expect(screen.queryByText('5:00')).toBeNull();
    expect(screen.queryByText('1:48')).toBeNull();
    expect(screen.getByLabelText(/1.00 km.*5'00"\/km.*144 bpm.*164 spm/)).toBeTruthy();
    expect(screen.getByLabelText(/0.36 km.*5'00"\/km.*--.*--/)).toBeTruthy();
    expect(screen.getAllByText('--').length).toBeGreaterThanOrEqual(2);

    const rendered = JSON.stringify(result.toJSON());
    expect(rendered.indexOf('연결된 신발이 없어요')).toBeLessThan(rendered.indexOf('구간 기록'));
  });
});
