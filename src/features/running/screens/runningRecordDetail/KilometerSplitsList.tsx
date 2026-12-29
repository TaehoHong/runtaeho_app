import { Card } from '~/shared/components/ui/Card';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { GREY, UI } from '~/shared/styles';
import { RunningStatusFormat } from '~/shared/utils/formatters';
import type { KilometerSplit } from '../../models/kilometerSplits';

interface KilometerSplitsListProps {
  splits: KilometerSplit[];
  isLoading: boolean;
  isError: boolean;
}

export function KilometerSplitsList({ splits, isLoading, isError }: KilometerSplitsListProps) {
  const t = useAppTranslation();
  const stateText = isError ? t('구간 기록을 불러오지 못했어요') : t('구간 기록이 없어요');

  return (
    <View style={styles.splitSection}>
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
        <Card style={styles.splitStateCard}>
          <ActivityIndicator size="small" color={UI.accent} />
        </Card>
      ) : splits.length === 0 ? (
        <Card style={styles.splitStateCard}>
          <Text style={styles.splitStateText}>{stateText}</Text>
        </Card>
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
    <Card
      style={[styles.splitRow, expanded && styles.splitRowExpanded]}
      accessible
      accessibilityLabel={`${distance}, ${t('평균 페이스')} ${RunningStatusFormat.paceFromSecondsPerKm(split.paceSecPerKm)}, ${t('평균 심박')} ${RunningStatusFormat.heartRate(split.heartRate)}, ${t('케이던스')} ${RunningStatusFormat.cadence(split.cadence)}`}
    >
      <View
        style={[styles.splitCell, styles.splitDistanceCell, expanded && styles.splitCellExpanded]}
      >
        <Svg
          width={14}
          height={14}
          viewBox="0 0 24 24"
          fill="none"
          stroke="#657067"
          strokeWidth={1.7}
          accessible={false}
        >
          <Circle cx={6} cy={19} r={3} />
          <Path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" />
          <Circle cx={18} cy={5} r={3} />
        </Svg>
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
          {RunningStatusFormat.heartRate(split.heartRate, {
            includeUnit: false,
          })}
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
    </Card>
  );
}

const formatSplitPace = (paceSecPerKm: number): string => {
  return RunningStatusFormat.paceFromSecondsPerKm(paceSecPerKm, {
    includeUnit: false,
  });
};

const formatSplitLabel = (split: KilometerSplit): string => {
  if (split.isPartial) {
    return RunningStatusFormat.distance(split.distanceMeters);
  }

  return RunningStatusFormat.distance(split.splitNumber * 1000);
};

const styles = StyleSheet.create({
  splitSection: {
    marginHorizontal: UI.margin,
    marginTop: UI.margin,
  },
  splitSectionHeader: {
    minHeight: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: UI.space,
  },
  splitSectionTitle: {
    fontSize: UI.title,
    lineHeight: 20,
    fontWeight: '700',
    color: '#102318',
  },
  splitSectionCount: {
    fontSize: UI.label,
    lineHeight: 16,
    fontWeight: '600',
    color: '#657067',
  },
  splitRows: {
    gap: UI.space,
  },
  splitRow: {
    minHeight: 40,

    borderWidth: 1,
    borderColor: GREY[200],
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
    fontSize: UI.body,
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

    borderWidth: 1,
    borderColor: GREY[200],
    alignItems: 'center',
    justifyContent: 'center',
  },
  splitStateText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: '#657067',
    textAlign: 'center',
  },
});
