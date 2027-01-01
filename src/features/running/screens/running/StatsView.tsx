import { useAppTranslation } from '~/i18n';
import React from 'react';
import { GREY, UI } from '~/shared/styles';
import { View, StyleSheet } from 'react-native';
import { Text } from '~/shared/components/typography';
import { useRunning } from '../../contexts/RunningContext';
import { RunningStatusFormat } from '~/shared/utils/formatters';

/**
 * 페이스 타입
 * - instant: 순간 페이스 (최근 10초 기준) - RunningActive에서 사용
 * - average: 전체 평균 페이스 (시작~현재) - RunningPaused, RunningFinished에서 사용
 */
type PaceType = 'instant' | 'average';

interface StatsViewProps {
  /**
   * 표시할 페이스 타입
   * @default 'average'
   */
  paceType?: PaceType;
  startingElapsed?: number | null | undefined;
}

/**
 * 러닝 통계 뷰 (피그마 디자인 기반)
 * 심박, 페이스, 러닝 시간 표시
 *
 * 정책: 센서 데이터 없으면 "--" 표시
 */
export const StatsView: React.FC<StatsViewProps> = ({ paceType = 'average', startingElapsed }) => {
  const t = useAppTranslation();
  const { elapsedTime, stats } = useRunning();

  const bpm = startingElapsed === undefined ? stats.bpm : undefined;
  const heartRate = RunningStatusFormat.heartRate(bpm, { includeUnit: false });
  const heartRateLabel = RunningStatusFormat.heartRate(bpm);

  // 페이스 타입에 따라 순간/평균 페이스 선택
  const paceData = paceType === 'instant' ? stats.instantPace : stats.pace;
  const seconds = startingElapsed === undefined ? paceData.totalSeconds : 0;
  const pace = RunningStatusFormat.paceFromSecondsPerKm(seconds, {
    includeUnit: false,
  });
  const runningTime =
    startingElapsed === null ? '--' : RunningStatusFormat.duration(startingElapsed ?? elapsedTime);

  return (
    <View style={styles.container}>
      {/* 심박 */}
      <View style={styles.statItem}>
        <Text style={styles.statLabel}>{t('심박')}</Text>
        <Text
          style={styles.statValue}
          accessibilityLabel={heartRateLabel}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          {heartRate}
          {heartRate !== heartRateLabel && <Text style={styles.statUnit}> bpm</Text>}
        </Text>
      </View>

      {/* 페이스 */}
      <View style={styles.statItem}>
        <Text style={styles.statLabel}>{t('페이스')}</Text>
        <Text
          style={styles.statValue}
          accessibilityLabel={RunningStatusFormat.paceFromSecondsPerKm(seconds)}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          {pace}
          <Text style={styles.statUnit}>/km</Text>
        </Text>
      </View>

      {/* 러닝 시간 */}
      <View style={styles.statItem}>
        <Text style={styles.statLabel}>{t('러닝 시간')}</Text>
        <Text
          style={styles.statValue}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          {runningTime}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    gap: UI.space,
  },
  statItem: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  statLabel: {
    fontSize: UI.label,
    fontWeight: '400',
    lineHeight: 16,
    color: GREY[500],
    marginBottom: 6,
  },
  statUnit: {
    fontSize: UI.label,
    fontWeight: '500',
    letterSpacing: 0,
  },
  statValue: {
    maxWidth: '100%',
    fontSize: 27,
    lineHeight: 33,
    fontWeight: '600',
    color: '#000000',
    letterSpacing: -0.5,
  },
});
