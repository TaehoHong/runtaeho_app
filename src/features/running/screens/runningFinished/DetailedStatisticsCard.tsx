import { useAppLanguage, useAppTranslation } from '~/i18n';
import React from 'react';
import { GREY, UI } from '~/shared/styles';
import { View, StyleSheet } from 'react-native';
import { Text } from '~/shared/components/typography';
import { useRunning } from '../../contexts/RunningContext';
import { RunningStatusFormat } from '~/shared/utils/formatters';

interface StatItemProps {
  title: string;
  subtitle: string;
  accessibilityLabel?: string;
}

interface DetailedStatisticsCardProps {
  distanceMeters?: number;
  durationSec?: number;
  heartRate?: number | null;
}

const StateItemCompactView: React.FC<StatItemProps> = ({ title, subtitle, accessibilityLabel }) => {
  useAppLanguage();
  return (
    <View style={styles.statItem}>
      <Text style={styles.statSubtitle}>{subtitle}</Text>
      <Text
        style={styles.statTitle}
        accessibilityLabel={accessibilityLabel}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
      >
        {title}
      </Text>
    </View>
  );
};

export const DetailedStatisticsCard: React.FC<DetailedStatisticsCardProps> = ({
  distanceMeters,
  durationSec,
  heartRate,
}) => {
  const t = useAppTranslation();
  const { currentRecord } = useRunning();
  const resolvedDistance = distanceMeters ?? currentRecord?.distance;
  const resolvedDurationSec = durationSec ?? currentRecord?.durationSec;
  const resolvedHeartRate = heartRate ?? currentRecord?.heartRate;

  // 러닝 종료 후 데이터가 없으면 기본값 표시
  if (resolvedDistance == null || resolvedDurationSec == null) {
    return (
      <View style={styles.container}>
        <View style={styles.row}>
          <StateItemCompactView title="--" subtitle={t('심박')} />
          <StateItemCompactView title={RunningStatusFormat.pace(null)} subtitle={t('페이스')} />
          <StateItemCompactView
            title={RunningStatusFormat.duration(null)}
            subtitle={t('러닝 시간')}
          />
        </View>
      </View>
    );
  }

  const heartRateText = RunningStatusFormat.heartRate(resolvedHeartRate, { includeUnit: false });
  const paceText = RunningStatusFormat.paceFromMetersAndSeconds(
    resolvedDistance,
    resolvedDurationSec,
  );
  const timeText = RunningStatusFormat.duration(resolvedDurationSec);

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <StateItemCompactView
          title={heartRateText}
          subtitle={t('심박')}
          accessibilityLabel={RunningStatusFormat.heartRate(resolvedHeartRate)}
        />

        <StateItemCompactView title={paceText} subtitle={t('페이스')} />

        <StateItemCompactView title={timeText} subtitle={t('러닝 시간')} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 16,
    marginHorizontal: 16,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: UI.space,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 6,
  },
  statSubtitle: {
    fontSize: UI.label,
    lineHeight: 16,
    fontWeight: '400',
    color: GREY[500],
  },
  statTitle: {
    width: '114%',
    textAlign: 'center',
    fontSize: 27,
    lineHeight: 33,
    letterSpacing: -0.6,
    fontWeight: '600',
    color: '#000000',
  },
});
