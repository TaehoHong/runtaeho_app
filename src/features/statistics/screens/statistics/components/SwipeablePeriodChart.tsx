/**
 * Swipeable Period Chart Component
 *
 * 차트 영역을 좌우 스와이프하여 이전/다음 기간 전환
 * - ScrollView 기반으로 네이티브 스크롤 느낌 제공
 * - 우로 스와이프: 이전 기간
 * - 좌로 스와이프: 다음 기간
 * - 미래 날짜 스와이프 제한
 *
 * 깜빡임 방지:
 * - 이전 차트 데이터 캐싱으로 전환 중에도 차트 표시
 * - 페이드 애니메이션 제거 (즉시 투명화가 깜빡임 원인)
 * - 스크롤 리셋 후 상태 업데이트로 순서 보장
 */

import React, { useRef, useCallback, useMemo, memo, useState, useEffect } from 'react';
import {
  ScrollView,
  useWindowDimensions,
  StyleSheet,
  View,
  ActivityIndicator,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Period, PeriodDirection, type ChartDataPoint } from '../../../models/types';
import { isFutureDate, calculateNextReferenceDate } from '../../../models/dateHelpers';
import { ChartTrendOptions } from './ChartTrendOptions';
import { PeriodChart } from './PeriodChart';
import { UI } from '~/shared/styles';

interface SwipeablePeriodChartProps {
  data: ChartDataPoint[];
  period: Period;
  isEmpty?: boolean;
  showEmptyPeriod?: boolean;
  referenceDate: Date;
  onSwipePeriodChange: (direction: PeriodDirection) => void;
  /** 초기 로딩 상태 (캐시 없음) - 오버레이 표시 */
  isInitialLoading?: boolean;
  /** 백그라운드 페칭 상태 (캐시 있음) - 오버레이 표시 안함 */
  isBackgroundFetching?: boolean;
  isTrendComparisonEnabled?: boolean;
  onTrendComparisonToggle?: ((enabled: boolean) => void) | undefined;

  // 비교 데이터 (누적 총거리 추이선)
  comparisonData?: ChartDataPoint[];
  prevComparisonData?: ChartDataPoint[];
  nextComparisonData?: ChartDataPoint[];

  // 프리페치 데이터 (스와이프 시 깜빡임 방지)
  prevData?: ChartDataPoint[];
  prevReferenceDate?: Date;
  prevIsEmpty?: boolean;
  nextData?: ChartDataPoint[];
  nextReferenceDate?: Date;
  nextIsEmpty?: boolean;
}

const EMPTY_CHART_DATA: ChartDataPoint[] = [];

/**
 * 캐시된 차트 데이터 타입
 */
interface CachedChartData {
  data: ChartDataPoint[];
  period: Period;
  comparisonData: ChartDataPoint[];
  isEmpty: boolean;
  referenceDate: Date;
}

const SwipeablePeriodChartComponent: React.FC<SwipeablePeriodChartProps> = ({
  data,
  period,
  isEmpty = false,
  showEmptyPeriod = false,
  referenceDate,
  onSwipePeriodChange,
  isInitialLoading = false,
  isBackgroundFetching = false,
  isTrendComparisonEnabled = true,
  onTrendComparisonToggle,
  // 비교 데이터
  comparisonData = EMPTY_CHART_DATA,
  prevComparisonData,
  nextComparisonData,
  // 프리페치 데이터
  prevData,
  prevReferenceDate: prevRefDateProp,
  prevIsEmpty: prevIsEmptyProp,
  nextData,
  nextReferenceDate: nextRefDateProp,
  nextIsEmpty: nextIsEmptyProp,
}) => {
  const { width: screenWidth } = useWindowDimensions();
  const scrollViewRef = useRef<ScrollView>(null);
  const isScrollingRef = useRef(false);

  useEffect(() => {
    scrollViewRef.current?.scrollTo({ x: screenWidth, animated: false });
  }, [screenWidth]);

  // 이전 차트 데이터 캐싱 (깜빡임 방지)
  // 새 데이터가 로딩되는 동안 이전 데이터를 계속 표시
  const [cachedChart, setCachedChart] = useState<CachedChartData>({
    data,
    period,
    comparisonData,
    isEmpty,
    referenceDate,
  });

  // 캐시 업데이트 조건:
  // 1. 백그라운드 페칭 중이 아닐 때 (데이터와 referenceDate가 일치)
  // 2. 또는 초기 로딩이 완료되었을 때
  // 이렇게 하면 referenceDate는 변경되었지만 data는 이전 값인 상태(불일치)에서
  // 캐시가 업데이트되지 않아 깜빡임 방지
  useEffect(() => {
    // 백그라운드 페칭 중이면 캐시 업데이트 보류
    // (referenceDate와 data 불일치 상태)
    if (isBackgroundFetching) {
      return;
    }

    // 데이터 페칭 완료 후 캐시 업데이트
    setCachedChart({
      data,
      period,
      comparisonData,
      isEmpty,
      referenceDate,
    });
  }, [data, period, comparisonData, isEmpty, referenceDate, isBackgroundFetching]);

  // 이전 기간의 referenceDate 계산 (캐시된 날짜 기준)
  const previousReferenceDate = useMemo(() => {
    return calculateNextReferenceDate(cachedChart.referenceDate, period, PeriodDirection.PREVIOUS);
  }, [cachedChart.referenceDate, period]);

  // 다음 기간의 referenceDate 계산 (캐시된 날짜 기준)
  const nextReferenceDate = useMemo(() => {
    return calculateNextReferenceDate(cachedChart.referenceDate, period, PeriodDirection.NEXT);
  }, [cachedChart.referenceDate, period]);

  // 미래 날짜 체크 (다음 기간으로 스와이프 가능 여부)
  const canSwipeToNext = useMemo(() => {
    return !isFutureDate(nextReferenceDate, period);
  }, [nextReferenceDate, period]);

  const hasTrendOption = useMemo(() => {
    return cachedChart.data.length > 0 || cachedChart.comparisonData.length > 0;
  }, [cachedChart.data.length, cachedChart.comparisonData.length]);

  const isChartOptionsButtonVisible = hasTrendOption && Boolean(onTrendComparisonToggle);

  // 스크롤 완료 시 기간 변경
  const handleMomentumScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      // 이미 처리 중이면 무시
      if (isScrollingRef.current) return;

      const offsetX = event.nativeEvent.contentOffset.x;
      const pageIndex = Math.round(offsetX / screenWidth);

      let direction: PeriodDirection | null = null;
      if (pageIndex === 0) {
        // 우로 스와이프 → 이전 기간으로 이동
        direction = PeriodDirection.PREVIOUS;
      } else if (pageIndex === 2) {
        // 좌로 스와이프 → 다음 기간으로 이동
        direction = PeriodDirection.NEXT;
      }

      if (direction !== null) {
        isScrollingRef.current = true;
        const capturedDirection = direction;

        // 1. 캐시를 프리페치 데이터로 즉시 업데이트 (스크롤 리셋 전!)
        // 이렇게 하면 스크롤 리셋 후 중앙 슬롯에 새 기간 데이터가 즉시 표시됨
        if (capturedDirection === PeriodDirection.NEXT && nextData && nextRefDateProp) {
          setCachedChart({
            data: nextData,
            period,
            comparisonData: nextComparisonData ?? EMPTY_CHART_DATA,
            isEmpty: nextIsEmptyProp ?? nextData.length === 0,
            referenceDate: nextRefDateProp,
          });
        } else if (capturedDirection === PeriodDirection.PREVIOUS && prevData && prevRefDateProp) {
          setCachedChart({
            data: prevData,
            period,
            comparisonData: prevComparisonData ?? EMPTY_CHART_DATA,
            isEmpty: prevIsEmptyProp ?? prevData.length === 0,
            referenceDate: prevRefDateProp,
          });
        }

        // 2. 스크롤을 중앙으로 리셋 (즉시, 애니메이션 없이)
        scrollViewRef.current?.scrollTo({ x: screenWidth, animated: false });

        // 3. 다음 프레임에서 상태 업데이트
        // requestAnimationFrame을 사용하여 스크롤 리셋이 완료된 후 상태 업데이트
        requestAnimationFrame(() => {
          // 상태 업데이트 → referenceDate 변경 → 새 데이터 페칭
          // 캐시는 이미 프리페치 데이터로 업데이트됨 → 깜빡임 없음
          onSwipePeriodChange(capturedDirection);

          // 4. 상태 업데이트 후 플래그 리셋
          requestAnimationFrame(() => {
            isScrollingRef.current = false;
          });
        });
      }
    },
    [
      onSwipePeriodChange,
      screenWidth,
      period,
      nextComparisonData,
      prevComparisonData,
      nextData,
      nextIsEmptyProp,
      nextRefDateProp,
      prevData,
      prevIsEmptyProp,
      prevRefDateProp,
    ],
  );

  // 스크롤 시작 시 상태 초기화
  const handleScrollBeginDrag = useCallback(() => {
    // 드래그 시작하면 스크롤 플래그 리셋
    isScrollingRef.current = false;
  }, []);

  return (
    <View style={styles.container}>
      {/* 초기 로딩 시에만 오버레이 표시 (캐시된 데이터가 있으면 표시 안함) */}
      {isInitialLoading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="small" color={UI.accent} />
        </View>
      )}

      <ScrollView
        ref={scrollViewRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleMomentumScrollEnd}
        onScrollBeginDrag={handleScrollBeginDrag}
        scrollEventThrottle={16}
        bounces={false}
        contentOffset={{ x: screenWidth, y: 0 }}
        scrollEnabled={!isInitialLoading}
      >
        {/* 이전 기간 - 프리페치 데이터 사용 */}
        <View style={{ width: screenWidth }}>
          <PeriodChart
            data={prevData ?? []}
            comparisonData={prevComparisonData ?? EMPTY_CHART_DATA}
            showTrendComparison={isTrendComparisonEnabled}
            period={period}
            isEmpty={prevIsEmptyProp ?? true}
            referenceDate={prevRefDateProp ?? previousReferenceDate}
          />
        </View>

        {/* 현재 기간 - 캐시된 데이터 사용 */}
        <View style={{ width: screenWidth }}>
          <PeriodChart
            data={cachedChart.data}
            comparisonData={cachedChart.comparisonData}
            showTrendComparison={isTrendComparisonEnabled}
            period={cachedChart.period}
            isEmpty={cachedChart.isEmpty}
            showEmptyPeriod={showEmptyPeriod && cachedChart.period === period}
            referenceDate={cachedChart.referenceDate}
          />
        </View>

        {/* 다음 기간 - 프리페치 데이터 사용 (미래면 렌더링하지 않음) */}
        {canSwipeToNext && (
          <View style={{ width: screenWidth }}>
            <PeriodChart
              data={nextData ?? []}
              comparisonData={nextComparisonData ?? EMPTY_CHART_DATA}
              showTrendComparison={isTrendComparisonEnabled}
              period={period}
              isEmpty={nextIsEmptyProp ?? true}
              referenceDate={nextRefDateProp ?? nextReferenceDate}
            />
          </View>
        )}
      </ScrollView>

      <ChartTrendOptions
        showButton={isChartOptionsButtonVisible}
        enabled={isTrendComparisonEnabled}
        onChange={onTrendComparisonToggle}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'relative',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
    borderRadius: UI.radius,
  },
});

// 모든 prop 변경을 반영해 프리페치 슬롯과 페칭 완료 후 캐시를 함께 갱신한다.
export const SwipeablePeriodChart = memo(SwipeablePeriodChartComponent);
