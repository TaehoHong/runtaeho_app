import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { GREY, PRIMARY } from '~/shared/styles';
import { RunningStatusFormat } from '~/shared/utils/formatters';
import type { KilometerSplit } from '../../models/kilometerSplits';

interface KilometerSplitsListProps {
  splits: KilometerSplit[];
  variant: 'route' | 'noMap';
  isLoading: boolean;
  isError: boolean;
}

export function KilometerSplitsList({
  splits,
  variant,
  isLoading,
  isError,
}: KilometerSplitsListProps) {
  const t = useAppTranslation();
  const stateText = isError ? t('구간 기록을 불러오지 못했어요') : t('구간 기록이 없어요');

  return (
    <View
      style={[
        styles.splitSection,
        variant === 'route' ? styles.splitSectionRoute : styles.splitSectionNoMap,
      ]}
    >
      {(isLoading || isError || splits.length > 0) && (
        <View style={styles.splitSectionHeader}>
          <Text style={styles.splitSectionTitle}>{t('구간 기록')}</Text>
          {splits.length > 0 ? (
            <Text style={styles.splitSectionCount}>
              {splits.length}
              {t('개')}
            </Text>
          ) : null}
        </View>
      )}

      {isLoading ? (
        <View style={styles.splitStateCard}>
          <ActivityIndicator size="small" color={PRIMARY[600]} />
        </View>
      ) : splits.length === 0 ? (
        <View style={styles.splitStateCard}>
          <Text style={styles.splitStateText}>{stateText}</Text>
        </View>
      ) : (
        <View style={styles.splitRows}>
          {splits.map((split) => (
            <KilometerSplitRow key={split.splitNumber} split={split} />
          ))}
        </View>
      )}
    </View>
  );
}

interface KilometerSplitRowProps {
  split: KilometerSplit;
}

function KilometerSplitRow({ split }: KilometerSplitRowProps) {
  const t = useAppTranslation();
  const { fontScale } = useWindowDimensions();
  const expanded = fontScale > 1.3;
  const distance = formatSplitLabel(split);

  return (
    <View
      style={[styles.splitRow, expanded && styles.splitRowExpanded]}
      accessible
      accessibilityLabel={`${distance}, ${t('평균 페이스')} ${RunningStatusFormat.paceFromSecondsPerKm(split.paceSecPerKm)}, ${t('평균 심박')} ${RunningStatusFormat.heartRate(split.heartRate)}, ${t('케이던스')} ${RunningStatusFormat.cadence(split.cadence)}`}
    >
      <View
        style={[styles.splitCell, styles.splitDistanceCell, expanded && styles.splitCellExpanded]}
      >
        <Ionicons name="git-branch-outline" size={14} color="#657067" accessible={false} />
        <Text style={styles.splitLabel}>{distance}</Text>
      </View>
      <View style={[styles.splitCell, styles.splitPaceCell, expanded && styles.splitCellExpanded]}>
        <Ionicons name="timer-outline" size={14} color="#657067" accessible={false} />
        <Text style={styles.splitPace}>{formatSplitPace(split.paceSecPerKm)}</Text>
      </View>
      <View
        style={[styles.splitCell, styles.splitSensorCell, expanded && styles.splitCellExpanded]}
      >
        <Ionicons name="heart-outline" size={14} color="#657067" accessible={false} />
        <Text style={styles.splitSensor}>
          {RunningStatusFormat.heartRate(split.heartRate, { includeUnit: false })}
        </Text>
      </View>
      <View
        style={[styles.splitCell, styles.splitSensorCell, expanded && styles.splitCellExpanded]}
      >
        <Ionicons name="footsteps-outline" size={14} color="#657067" accessible={false} />
        <Text style={styles.splitSensor}>
          {RunningStatusFormat.cadence(split.cadence, { includeUnit: false })}
        </Text>
      </View>
    </View>
  );
}

const formatSplitPace = (paceSecPerKm: number): string => {
  return RunningStatusFormat.paceFromSecondsPerKm(paceSecPerKm, { includeUnit: false });
};

const formatSplitLabel = (split: KilometerSplit): string => {
  if (split.isPartial) {
    return RunningStatusFormat.distance(split.distanceMeters);
  }

  return RunningStatusFormat.distance(split.splitNumber * 1000);
};

const styles = StyleSheet.create({
  splitSection: {
    marginHorizontal: 16,
  },
  splitSectionRoute: {
    marginTop: 22,
  },
  splitSectionNoMap: {
    marginTop: 24,
  },
  splitSectionHeader: {
    minHeight: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  splitSectionTitle: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: '800',
    color: '#102318',
  },
  splitSectionCount: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: '#657067',
  },
  splitRows: {
    gap: 4,
  },
  splitRow: {
    minHeight: 40,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: GREY[200],
    borderRadius: 8,
    backgroundColor: GREY.WHITE,
    paddingHorizontal: 8,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  splitRowExpanded: {
    flexWrap: 'wrap',
  },
  splitCell: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  splitDistanceCell: {
    width: 0,
    flexGrow: 1,
    justifyContent: 'flex-start',
  },
  splitPaceCell: {
    width: 66,
  },
  splitSensorCell: {
    width: 44,
  },
  splitCellExpanded: {
    width: '48%',
    flexGrow: 0,
    justifyContent: 'flex-start',
  },
  splitLabel: {
    fontSize: 13,
    lineHeight: 20,
    fontWeight: '600',
    color: GREY[900],
  },
  splitPace: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    color: GREY[900],
  },
  splitSensor: {
    fontSize: 13,
    lineHeight: 20,
    fontWeight: '500',
    color: '#657067',
  },
  splitStateCard: {
    minHeight: 64,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: GREY[200],
    borderRadius: 8,
    backgroundColor: GREY.WHITE,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  splitStateText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: '#657067',
    textAlign: 'center',
  },
});
