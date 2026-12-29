import { useAppLanguage, useAppTranslation } from '~/i18n';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TopScreenSafeAreaView } from '~/shared/components';
import { Text } from '~/shared/components/typography';
import { Icon } from '~/shared/components/ui';
import { cardStyle, GREY, headerTitleStyle, RED, UI } from '~/shared/styles';
import { PointFilter, PointFilterConfig, type PointHistoryViewModel } from '../models/Point';
import { usePointViewModel, type PointHistoryIssue } from '../hooks/usePointViewModel';

interface PointHistoryViewProps {
  onClose: () => void;
}

export const PointHistoryScreen: React.FC<PointHistoryViewProps> = ({ onClose }) => {
  const t = useAppTranslation();
  const {
    selectedFilter,
    currentPoints,
    filteredPointHistory,
    isLoading,
    isLoadingMore,
    hasMoreData,
    historyIssue,
    retryRecentHistory,
    retryOlderHistory,
    selectFilter,
    refreshPointHistory,
    loadMoreHistories,
  } = usePointViewModel();

  const [isRefreshing, setIsRefreshing] = React.useState(false);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshPointHistory();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleLoadMore = () => {
    if (!historyIssue && hasMoreData && !isLoadingMore) void loadMoreHistories();
  };

  const issue = historyIssue ? (
    <HistoryIssue
      issue={historyIssue}
      onRetry={historyIssue.source === 'recent' ? retryRecentHistory : retryOlderHistory}
    />
  ) : null;

  return (
    <SafeAreaProvider>
      <TopScreenSafeAreaView style={styles.container} testID="point-history-screen">
        {/* 헤더 */}
        <Header onClose={onClose} />

        {/* 현재 보유 포인트 */}
        <CurrentPointCard points={currentPoints} />

        {/* 포인트 내역 섹션 */}
        <View style={styles.historySection}>
          {/* 타이틀 + 필터 탭 */}
          <View style={styles.historySectionHeader}>
            <Text style={styles.historyTitle}>{t('포인트 내역')}</Text>
            <FilterTabs selected={selectedFilter} onSelect={selectFilter} />
          </View>

          {/* 내역 리스트 */}
          {isLoading ? (
            <LoadingState />
          ) : (
            <FlatList
              testID="point-history-list"
              style={styles.list}
              data={filteredPointHistory}
              keyExtractor={(item) => `point-history-${item.id}`}
              renderItem={({ item }) => <HistoryItem history={item} />}
              ListEmptyComponent={issue ?? <EmptyState />}
              ListFooterComponent={
                filteredPointHistory.length > 0 && issue ? (
                  issue
                ) : isLoadingMore ? (
                  <ActivityIndicator style={styles.loadingMore} />
                ) : null
              }
              onEndReached={handleLoadMore}
              onEndReachedThreshold={0.5}
              refreshControl={
                <RefreshControl
                  refreshing={isRefreshing && historyIssue?.status !== 'paused'}
                  onRefresh={handleRefresh}
                />
              }
              showsVerticalScrollIndicator={false}
            />
          )}
        </View>
      </TopScreenSafeAreaView>
    </SafeAreaProvider>
  );
};

// ========== 내부 컴포넌트들 ==========

/**
 * 헤더 컴포넌트
 * Figma: 뒤로가기 버튼 + "포인트" 타이틀
 */
interface HeaderProps {
  onClose: () => void;
}

const Header: React.FC<HeaderProps> = ({ onClose }) => {
  const t = useAppTranslation();
  return (
    <View style={styles.header}>
      <TouchableOpacity
        onPress={onClose}
        style={styles.backButton}
        testID="point-history-close"
        accessibilityRole="button"
        accessibilityLabel={t('뒤로 가기')}
      >
        <Ionicons name="chevron-back" size={24} color={GREY[900]} />
      </TouchableOpacity>
      <Text style={styles.headerTitle}>{t('포인트')}</Text>
      <View style={styles.headerSpacer} />
    </View>
  );
};

/**
 * 현재 보유 포인트 카드
 * Figma: 중앙 정렬, 아이콘 + 포인트 표시
 */
interface CurrentPointCardProps {
  points: number;
}

const CurrentPointCard: React.FC<CurrentPointCardProps> = ({ points }) => {
  const t = useAppTranslation();
  return (
    <View style={styles.pointCard}>
      <Text style={styles.pointCardLabel}>{t('현재 보유 포인트')}</Text>
      <View style={styles.pointCardValue}>
        <Icon name="point" size={24} />
        <Text style={styles.pointCardText}>{points.toLocaleString()} P</Text>
      </View>
    </View>
  );
};

/**
 * 필터 탭 컴포넌트
 * Figma: 전체/적립/사용 탭
 */
interface FilterTabsProps {
  selected: PointFilter;
  onSelect: (filter: PointFilter) => void;
}

const FilterTabs: React.FC<FilterTabsProps> = ({ selected, onSelect }) => {
  const t = useAppTranslation();
  const filters = [PointFilter.ALL, PointFilter.EARNED, PointFilter.SPENT];

  return (
    <View style={styles.filterTabs}>
      {filters.map((filter) => {
        const isSelected = selected === filter;
        const config = PointFilterConfig[filter];

        return (
          <TouchableOpacity
            key={filter}
            style={[styles.filterTab, isSelected && styles.filterTabSelected]}
            onPress={() => onSelect(filter)}
            testID={`point-filter-${filter}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
          >
            <Text style={[styles.filterTabText, isSelected && styles.filterTabTextSelected]}>
              {config.getDisplayName(t)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

/**
 * 개별 내역 아이템
 * Figma: 좌측(제목+날짜), 우측(포인트)
 */
interface HistoryItemProps {
  history: PointHistoryViewModel;
}

const HistoryItem: React.FC<HistoryItemProps> = ({ history }) => {
  useAppLanguage();
  const pointColor = history.isPositive ? styles.pointPositive : styles.pointNegative;

  return (
    <View style={styles.historyItem}>
      <View style={styles.historyItemLeft}>
        <Text style={styles.historyItemTitle}>{history.title}</Text>
        <Text style={styles.historyItemDate}>{history.formattedDate}</Text>
      </View>
      <Text style={[styles.historyItemPoint, pointColor]}>{history.formattedPoint}</Text>
    </View>
  );
};

/**
 * 빈 상태 컴포넌트
 * Figma: "포인트 내역이 없습니다."
 */
const EmptyState: React.FC = () => {
  const t = useAppTranslation();
  return (
    <View style={styles.emptyState}>
      <Text style={[styles.emptyStateText, styles.emptyHistoryText]}>
        {t('포인트 내역이 없습니다.')}
      </Text>
    </View>
  );
};

function HistoryIssue({ issue, onRetry }: { issue: PointHistoryIssue; onRetry: () => void }) {
  const t = useAppTranslation();
  const isPaused = issue.status === 'paused';
  const messageKey = isPaused
    ? '네트워크 연결을 확인해주세요.'
    : issue.source === 'recent'
      ? '포인트 내역을 불러오지 못했어요.'
      : '이전 포인트 내역을 불러오지 못했어요.';

  return (
    <View style={styles.emptyState}>
      <Text style={styles.emptyStateText}>{t(messageKey)}</Text>
      {!isPaused && (
        <TouchableOpacity style={styles.retryButton} onPress={onRetry} accessibilityRole="button">
          <Text style={styles.retryText}>{t('다시 시도')}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

/**
 * 로딩 상태
 */
const LoadingState: React.FC = () => {
  useAppLanguage();
  return (
    <View style={styles.loadingState}>
      <ActivityIndicator size="large" color={GREY[800]} />
    </View>
  );
};

// ========== 스타일 ==========

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: GREY[50],
  },

  // ===== 헤더 =====
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    minHeight: UI.headerHeight,
  },
  backButton: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTitle: headerTitleStyle,
  headerSpacer: {
    width: 44, // 뒤로가기 버튼과 대칭
  },

  // ===== 현재 보유 포인트 카드 =====
  pointCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: UI.gap,
  },
  pointCardLabel: {
    fontSize: UI.label,
    lineHeight: 18,
    fontWeight: '600',
    color: GREY[500],
    fontFamily: 'Pretendard',
    marginBottom: 8,
  },
  pointCardValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: UI.space,
  },
  pointCardText: {
    fontSize: 24,
    lineHeight: 32,
    fontWeight: '600',
    color: GREY[900],
    fontFamily: 'Pretendard',
  },

  // ===== 포인트 내역 섹션 =====
  historySection: {
    ...cardStyle,
    flexShrink: 1,
    marginHorizontal: UI.margin,
    marginBottom: UI.margin,
    paddingBottom: 0,
  },
  historySectionHeader: {
    marginBottom: 6,
  },
  historyTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: GREY[900],
    fontFamily: 'Pretendard',
    lineHeight: 24,
    marginBottom: UI.gap,
  },

  // ===== 필터 탭 =====
  filterTabs: {
    flexDirection: 'row',
    gap: UI.space,
  },
  filterTab: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: UI.radius,
    borderWidth: 1,
    borderColor: GREY[300],
  },
  filterTabSelected: {
    backgroundColor: GREY[800],
    borderColor: GREY[800],
  },
  filterTabText: {
    fontSize: UI.body,
    lineHeight: 18,
    fontWeight: '400',
    color: GREY[700],
    fontFamily: 'Pretendard',
  },
  filterTabTextSelected: {
    fontWeight: '600',
    color: GREY.WHITE,
  },

  // ===== 내역 리스트 =====
  list: {
    flexGrow: 0,
    flexShrink: 1,
  },
  historyItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 16,
  },
  historyItemLeft: {
    flex: 1,
    gap: UI.space,
  },
  historyItemTitle: {
    fontSize: UI.body,
    lineHeight: 18,
    fontWeight: '600',
    color: GREY[900],
    fontFamily: 'Pretendard',
  },
  historyItemDate: {
    fontSize: UI.label,
    lineHeight: 18,
    fontWeight: '400',
    color: GREY[600],
    fontFamily: 'Pretendard',
  },
  historyItemPoint: {
    fontSize: 18,
    fontWeight: '600',
    fontFamily: 'Pretendard',
    marginLeft: 12,
  },
  pointPositive: {
    color: UI.accent, // 녹색 (적립)
  },
  pointNegative: {
    color: RED[400], // 빨간색 (사용)
  },

  // ===== 빈 상태 =====
  emptyState: {
    minHeight: 100,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: UI.padding,
  },
  emptyStateText: {
    fontSize: UI.body,
    fontWeight: '400',
    color: GREY[500],
    fontFamily: 'Pretendard',
  },
  emptyHistoryText: {
    fontWeight: '500',
    color: GREY[700],
  },

  retryButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  retryText: {
    color: UI.accent,
    fontWeight: '600',
  },
  // ===== 로딩 상태 =====
  loadingState: {
    minHeight: 100,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: UI.padding,
  },
  loadingMore: {
    paddingVertical: 20,
  },
});
