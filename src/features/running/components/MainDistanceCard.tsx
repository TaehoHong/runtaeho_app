import { useAppTranslation } from '~/i18n';
import React from 'react';
import { GREY } from '~/shared/styles';
import { View, StyleSheet } from 'react-native';
import { Text } from '~/shared/components/typography';
import { MIN_SAVED_DISTANCE_METERS } from '../models/RunningRecord';
import { useRunning } from '../contexts/RunningContext';
import { RunningStatusFormat } from '~/shared/utils/formatters';

interface MainDistanceCardProps {
  distanceMeters?: number;
}

/**
 * 현재 누적 거리 카드
 * "현재 누적 거리" + "00.0 km"
 */
export const MainDistanceCard: React.FC<MainDistanceCardProps> = ({ distanceMeters }) => {
  const t = useAppTranslation();
  const { distance } = useRunning();
  const belowMinimum = distanceMeters === undefined && distance < MIN_SAVED_DISTANCE_METERS;
  const resolvedDistance = distanceMeters ?? distance;

  const distanceParts = RunningStatusFormat.distanceParts(resolvedDistance);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>
        {belowMinimum ? t('기록을 저장하려면 10m 이상 측정해야 해요.') : t('현재 누적 거리')}
      </Text>
      <View style={styles.distanceContainer}>
        <Text style={styles.distanceValue}>{distanceParts.value}</Text>
        <Text style={styles.distanceUnit}>{distanceParts.unit}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    width: '100%',
  },
  label: {
    fontSize: 12,
    fontWeight: '400',
    color: GREY[700],
    marginBottom: 16,
  },
  distanceContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  distanceValue: {
    fontSize: 48,
    fontWeight: '700',
    color: '#000000',
    letterSpacing: -1,
  },
  distanceUnit: {
    fontSize: 48,
    fontWeight: '700',
    color: '#000000',
  },
});
