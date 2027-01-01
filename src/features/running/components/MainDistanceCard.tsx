import { useAppTranslation } from '~/i18n';
import React from 'react';
import { GREY, UI } from '~/shared/styles';
import { View, StyleSheet } from 'react-native';
import { Text } from '~/shared/components/typography';
import { useRunning } from '../contexts/RunningContext';
import { RunningStatusFormat } from '~/shared/utils/formatters';

interface MainDistanceCardProps {
  distanceMeters?: number | null;
  finished?: boolean;
}

export const MainDistanceCard: React.FC<MainDistanceCardProps> = ({
  distanceMeters,
  finished = false,
}) => {
  const t = useAppTranslation();
  const { distance } = useRunning();
  const resolvedDistance = distanceMeters ?? distance;

  const distanceParts = RunningStatusFormat.distanceParts(resolvedDistance);

  return (
    <View style={[styles.container, finished && styles.finishedContainer]}>
      <Text style={styles.label}>{t('거리')}</Text>
      <View style={styles.distanceContainer}>
        <Text style={styles.distanceValue}>
          {distanceMeters === null ? '--' : distanceParts.value}
        </Text>
        {distanceMeters !== null && <Text style={styles.distanceValue}>{distanceParts.unit}</Text>}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  finishedContainer: {
    paddingTop: 25,
    paddingBottom: 5,
  },
  label: {
    fontSize: UI.label,
    fontWeight: '400',
    color: GREY[500],
    lineHeight: 16,
    marginBottom: 8,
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
    lineHeight: 57,
  },
});
