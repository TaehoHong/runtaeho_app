import { useAppTranslation } from '~/i18n';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { getSessionSnapshot, isSessionCurrent } from '~/features/auth/stores/authStore';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { type LeagueResult, LeagueResultStatus } from '../../models/League';
import { useConfirmResult } from '../../queries/leagueQueries';
import { LeagueResultCharacterView } from './LeagueResultCharacterView';
import { ResultScoreboard } from './ResultScoreboard';
import { RankingSection } from './RankingSection';
import { UI, PRIMARY } from '~/shared/styles';
import { RunningStatusFormat } from '~/shared/utils/formatters';

interface LeagueResultDetailViewProps {
  result: LeagueResult;
  participantId?: number | undefined;
}

export const LeagueResultDetailScreen = ({
  result,
  participantId,
}: LeagueResultDetailViewProps) => {
  const t = useAppTranslation();
  const { height, fontScale } = useWindowDimensions();
  const expanded = fontScale > 1.3;
  const scrollSummary = height < 680 || expanded;
  // 결과 확인 완료 API (캐시 무효화 포함)
  const captureLifetime = useScreenLifetime();
  const confirmMutation = useConfirmResult(
    participantId ?? result.participants.find((participant) => participant.isMe)?.id,
  );

  // 확인 버튼 클릭
  const handleConfirm = () => {
    const isCurrent = captureLifetime();
    const session = getSessionSnapshot();
    confirmMutation.mutate(undefined, {
      onSettled: (_, error) => {
        if (error) console.error('결과 확인 실패:', error);
        if (!isCurrent() || !isSessionCurrent(session)) return;
        // /league 스택을 완전히 빠져나가기: 2번 back
        router.back(); // result-detail → result
        router.back(); // result → 탭(원래 위치)
      },
    });
  };

  // 승급 시에만 보상 포인트 표시
  const showRewardPoints =
    result.resultStatus === LeagueResultStatus.PROMOTED &&
    result.rewardPoints != null &&
    result.rewardPoints > 0;

  const reward = showRewardPoints ? (
    <View style={styles.rewardCard}>
      <Text style={styles.rewardLabel}>{t('승격 보상 포인트')}</Text>
      <Text style={styles.rewardValue}>
        {RunningStatusFormat.points(result.rewardPoints, { signed: true, useGrouping: true })}
      </Text>
    </View>
  ) : null;

  return (
    <SafeAreaView
      testID="league-result-detail"
      style={styles.container}
      edges={['bottom', 'left', 'right']}
    >
      <View>
        <LeagueResultCharacterView resultStatus={result.resultStatus} />
        <ResultScoreboard result={result} />
      </View>
      <View style={styles.contentContainer}>
        {result.participants.length === 0 ? (
          <ScrollView>{reward}</ScrollView>
        ) : (
          <>
            {!scrollSummary && reward}
            <RankingSection
              participants={result.participants}
              variant="result"
              pageHeader={scrollSummary ? <>{reward}</> : undefined}
            />
          </>
        )}
        <View style={styles.footer}>
          <ActionButton
            label={confirmMutation.isPending ? t('처리 중...') : t('확인')}
            busy={confirmMutation.isPending}
            spinner
            onPress={handleConfirm}
          />
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    // GlobalCharacterHost가 이 화면 뒤에서 리그 결과 장면을 그린다.
    backgroundColor: 'transparent',
  },
  contentContainer: {
    flex: 1,
    backgroundColor: UI.background,
    paddingHorizontal: UI.margin,
    paddingTop: UI.gap,
  },
  rewardCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#E4F9DF',
    borderRadius: UI.radius,
    paddingHorizontal: 16,
    paddingVertical: 8,
    minHeight: UI.height,
    marginBottom: UI.gap,
    gap: UI.space,
  },
  rewardLabel: {
    fontSize: UI.body,
    fontWeight: '600',
    color: PRIMARY[950],
  },
  rewardValue: {
    fontSize: UI.title,
    fontWeight: '700',
    color: PRIMARY[950],
    marginLeft: 'auto',
  },
  footer: {
    paddingVertical: 12,
  },
});
