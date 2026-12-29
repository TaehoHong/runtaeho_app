import { useAppTranslation } from '~/i18n';
import { useEffect, useState } from 'react';
import { FollowTabs } from '~/features/follow/components/FollowControls';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';
import { NativeText as Text } from '~/shared/components/typography';
import { TopScreenSafeAreaView } from '~/shared/components';
import { GREY, UI } from '~/shared/styles';
import { useAppStore } from '~/stores/app/appStore';
import { useLeagueResultNavigation } from '../../hooks/useLeagueResultNavigation';
import { useLeagueViewModel } from '../../hooks/useLeagueViewModel';
import { FriendRanking } from './FriendRanking';
import { LeagueHeader } from './LeagueHeader';
import { LeagueNotJoinedView } from './LeagueNotJoinedView';
import { MyRankCard } from './MyRankCard';
import { RankingSection } from '../leagueResultDetail/RankingSection';

import { useLeagueFocusRefresh } from './useLeagueFocusRefresh';

export function LeagueScreen() {
  const t = useAppTranslation();
  const { fontScale } = useWindowDimensions();
  const expanded = fontScale > 1.3;
  const [selected, setSelected] = useState<'league' | 'friends'>('league');
  useLeagueResultNavigation();

  // RunningFinishedScreen records the previous rank for the next ranking animation.
  const previousLeagueRank = useAppStore((state) => state.previousLeagueRank);
  const setPreviousLeagueRank = useAppStore((state) => state.setPreviousLeagueRank);

  const {
    formattedData,
    isLoading,
    isRefreshing,
    hasError,
    hasValidData,
    isNotJoined,
    error,
    handleRefresh,
  } = useLeagueViewModel();

  useLeagueFocusRefresh(handleRefresh);

  // 순위가 변경되면 애니메이션 후 previousLeagueRank 초기화
  useEffect(() => {
    if (selected === 'league' && formattedData?.myRank && previousLeagueRank !== null) {
      // 애니메이션 시간(1초) 후 초기화
      const timer = setTimeout(() => {
        setPreviousLeagueRank(null);
      }, 1100);

      return () => clearTimeout(timer);
    }
  }, [formattedData?.myRank, previousLeagueRank, selected, setPreviousLeagueRank]);

  // 컨텐츠 렌더링 함수
  const renderContent = () => {
    // 로딩 상태
    if (isLoading && !hasValidData) {
      return (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={UI.accent} />
          <Text style={styles.loadingText}>{t('리그 정보를 불러오는 중...')}</Text>
        </View>
      );
    }

    // 에러 상태
    if (hasError && !hasValidData) {
      return (
        <View style={styles.centerContainer}>
          <Text style={styles.errorText}>{t('데이터를 불러올 수 없습니다')}</Text>
          <Text style={styles.errorSubText}>{error?.message || t('네트워크를 확인해주세요')}</Text>
        </View>
      );
    }

    // 리그 미참가 상태
    if (isNotJoined) {
      return <LeagueNotJoinedView />;
    }

    // 정상 데이터
    if (formattedData) {
      const summary = (
        <>
          {/* 상단: 티어 정보 */}
          <LeagueHeader tierType={formattedData.tierType} expanded={expanded} />

          {/* 내 순위 카드 */}
          <MyRankCard
            myRank={formattedData.myRank}
            totalParticipants={formattedData.totalParticipants}
            myDistanceFormatted={formattedData.myDistanceFormatted}
            promotionCutRank={formattedData.promotionCutRank}
            relegationCutRank={formattedData.relegationCutRank}
            promotionStatus={formattedData.promotionStatus}
            progressPosition={formattedData.progressPosition}
            expanded={expanded}
          />
        </>
      );

      return (
        <>
          {!expanded && summary}
          {/* 순위표 (스크롤 가능 영역) */}
          <RankingSection
            participants={formattedData.participants}
            previousRank={previousLeagueRank ?? undefined}
            isRefreshing={isRefreshing}
            onRefresh={handleRefresh}
            pageHeader={expanded ? summary : undefined}
          />
        </>
      );
    }

    return null;
  };

  return (
    <View style={styles.screen} testID="league-screen">
      <TopScreenSafeAreaView style={styles.safeArea}>
        <FollowTabs
          variant="league"
          tabs={[
            { value: 'league', label: t('리그') },
            { value: 'friends', label: t('친구 순위') },
          ]}
          selected={selected}
          onSelect={setSelected}
        />
        {selected === 'league' ? (
          <View style={styles.container}>{renderContent()}</View>
        ) : (
          <FriendRanking />
        )}
      </TopScreenSafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    backgroundColor: UI.background,
  },
  container: {
    flex: 1,
    backgroundColor: GREY[50],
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
    fontSize: UI.title,
    fontFamily: 'Pretendard-Medium',
    fontWeight: '500',
    color: GREY[500],
  },
  errorText: {
    fontSize: 18,
    fontFamily: 'Pretendard-SemiBold',
    fontWeight: '600',
    color: GREY[900],
    marginBottom: 8,
    textAlign: 'center',
  },
  errorSubText: {
    fontSize: UI.body,
    fontFamily: 'Pretendard-Medium',
    fontWeight: '500',
    color: GREY[500],
    textAlign: 'center',
  },
});
