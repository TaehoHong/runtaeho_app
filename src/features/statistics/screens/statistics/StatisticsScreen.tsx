import { useAppTranslation } from '~/i18n';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Period, PeriodDirection } from '../../models/types';
import { calculateNextReferenceDate } from '../../models/dateHelpers';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AdBanner } from '~/features/ads/AdBanner';
import { useStatisticsViewModel } from './useStatisticsViewModel';
import { DateFilterTabs } from './components/DateFilterTabs';
import { SwipeablePeriodChart } from './components/SwipeablePeriodChart';
import { RunningRecordList } from './components/RunningRecordList';
import { StatisticsSummaryCard } from './components/StatisticsSummaryCard';
import { StatisticsErrorBoundary } from './components/StatisticsErrorBoundary';
import { GREY, UI } from '~/shared/styles';
import { getMainTabBarHeight } from '~/shared/utils/safeAreaPolicy';
import { useStatisticsRefresh } from './useStatisticsRefresh';

export function StatisticsScreen() {
  const t = useAppTranslation();
  const [selectedPeriod, setSelectedPeriod] = useState<Period>(Period.MONTH);
  const [referenceDate, setReferenceDate] = useState<Date>(new Date());
  const [isTrendComparisonEnabled, setIsTrendComparisonEnabled] = useState(true);
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();

  const {
    summary,
    chartData,
    isLoading,
    isInitialLoading,
    isBackgroundFetching,
    hasError,
    hasValidData,
    showEmptyPeriod,
    error,
    handleRefresh,
    currentPeriodRange,
    // 프리페치 데이터
    prevChartData,
    nextChartData,
    prevReferenceDate,
    nextReferenceDate,
    prevIsEmpty,
    nextIsEmpty,
  } = useStatisticsViewModel(selectedPeriod, referenceDate);

  const { isManualRefreshing, handleManualRefresh } = useStatisticsRefresh(handleRefresh);

  // 기간 변경 핸들러 - period가 변경되면 referenceDate를 오늘로 리셋
  const onPeriodChange = (period: Period) => {
    setSelectedPeriod(period);
    setReferenceDate(new Date()); // 탭 전환 시 오늘로 리셋
  };

  // 스와이프 기간 변경 핸들러
  const handleSwipePeriodChange = useCallback(
    (direction: PeriodDirection) => {
      setReferenceDate((prev) => calculateNextReferenceDate(prev, selectedPeriod, direction));
    },
    [selectedPeriod],
  );

  // 데이터 상태 계산
  const isEmpty = !hasValidData;

  // 컨텐츠 렌더링 함수
  const renderContent = () => {
    // 로딩 상태 (초기 로딩)
    if (isLoading && !hasValidData) {
      return (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={UI.accent} />
          <Text style={styles.loadingText}>{t('통계를 불러오는 중...')}</Text>
        </View>
      );
    }

    // 에러 상태 (초기 로딩 실패)
    if (hasError && !hasValidData) {
      return (
        <View style={styles.centerContainer}>
          <Text style={styles.errorText}>{t('데이터를 불러올 수 없습니다')}</Text>
          <Text style={styles.errorSubText}>{error?.message || t('네트워크를 확인해주세요')}</Text>
        </View>
      );
    }

    // 정상 데이터 또는 Empty 상태
    return (
      <>
        {/* 상단: 날짜 필터 탭 */}
        <DateFilterTabs selected={selectedPeriod} onSelect={onPeriodChange} />

        {/* 선택 기간 총 거리 요약 */}
        {!(showEmptyPeriod && selectedPeriod === Period.YEAR) && (
          <StatisticsSummaryCard
            runCount={summary?.runCount ?? 0}
            totalDistance={summary?.totalDistance ?? 0}
            averagePace={summary?.averagePace ?? 0}
            distanceOnly={showEmptyPeriod && selectedPeriod === Period.WEEK}
          />
        )}

        {/* 기간별 차트 (스와이프 가능) */}
        <SwipeablePeriodChart
          data={chartData}
          showEmptyPeriod={showEmptyPeriod}
          comparisonData={prevChartData}
          period={selectedPeriod}
          isEmpty={isEmpty}
          referenceDate={referenceDate}
          onSwipePeriodChange={handleSwipePeriodChange}
          isInitialLoading={isInitialLoading}
          isBackgroundFetching={isBackgroundFetching}
          isTrendComparisonEnabled={isTrendComparisonEnabled}
          onTrendComparisonToggle={setIsTrendComparisonEnabled}
          // 프리페치 데이터 전달
          prevData={prevChartData}
          prevReferenceDate={prevReferenceDate}
          prevIsEmpty={prevIsEmpty}
          nextData={nextChartData}
          nextReferenceDate={nextReferenceDate}
          nextIsEmpty={nextIsEmpty}
        />

        <AdBanner inline visible={hasValidData} />

        {/* Empty State 또는 러닝 기록 리스트 */}
        <RunningRecordList
          startDate={currentPeriodRange.startDate}
          endDate={currentPeriodRange.endDate}
          emptyMessage={showEmptyPeriod ? null : t('선택한 기간에 러닝 기록이 없어요.')}
        />
      </>
    );
  };

  return (
    <View style={styles.screen} testID="statistics-screen">
      <StatisticsErrorBoundary onRetry={handleRefresh}>
        <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
          <ScrollView
            style={styles.container}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: getMainTabBarHeight(insets.bottom, fontScale) + 20 },
            ]}
            refreshControl={
              <RefreshControl refreshing={isManualRefreshing} onRefresh={handleManualRefresh} />
            }
          >
            {renderContent()}
          </ScrollView>
        </SafeAreaView>
      </StatisticsErrorBoundary>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    backgroundColor: GREY[50],
  },
  container: {
    flex: 1,
    backgroundColor: GREY[50],
  },
  scrollContent: {
    flexGrow: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: GREY[50],
    padding: 20,
    minHeight: 400,
  },
  loadingText: {
    marginTop: 16,
    fontSize: UI.body,
    fontWeight: '500',
    color: GREY[500],
  },
  errorText: {
    fontSize: UI.title,
    fontWeight: '600',
    color: GREY[900],
    marginBottom: 8,
    textAlign: 'center',
  },
  errorSubText: {
    fontSize: UI.body,
    fontWeight: '500',
    color: GREY[500],
    textAlign: 'center',
  },
});
