import { Card } from '~/shared/components/ui/Card';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useAppLanguage, useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { UI } from '~/shared/styles';
import { RunningStatusFormat } from '~/shared/utils/formatters';
import { calculateAveragePace, type RunningRecord } from '../../models/RunningRecord';
import { RunningRecordSource } from '../../components/RunningRecordSource';

interface RunningRecordSummaryProps {
  record: RunningRecord;
}

export function RunningRecordSummary({ record }: RunningRecordSummaryProps) {
  return (
    <>
      <RecordHero record={record} />
      <StatsGrid record={record} />
    </>
  );
}

function RecordHero({ record }: RunningRecordSummaryProps) {
  const t = useAppTranslation();
  const distance = RunningStatusFormat.distanceParts(record.distance);
  const { fontScale } = useWindowDimensions();

  let exclusionReason: string | null = null;
  if (
    record.acceptanceStatus !== 'PENDING' &&
    record.pointAwarded !== true &&
    (record.pointExclusionReason != null || record.pointEligible === false)
  ) {
    switch (record.pointExclusionReason) {
      case 'MANUAL_ENTRY':
        exclusionReason = t('수동 입력 기록이라 포인트·리그에 반영되지 않았어요.');
        break;
      case 'RECORDING_METHOD_UNKNOWN':
        exclusionReason = t('기기 측정 여부를 확인할 수 없어 개인 기록으로 저장했어요.');
        break;
      case 'BEFORE_POINT_CUTOFF':
        exclusionReason = t('포인트 지급 기준 시각 이전 기록이에요.');
        break;
      case 'OVERLAPPING_ACTIVITY':
        exclusionReason = t('이미 인정된 러닝과 시간이 겹쳐 포인트·리그에 반영되지 않았어요.');
        break;
      default:
        exclusionReason = t('포인트 제외 사유 정보가 없어요.');
    }
  }

  let recordingMethodLabel: string | null = null;
  switch (record.recordingMethod) {
    case 'MANUAL':
      if (!exclusionReason || record.pointExclusionReason !== 'MANUAL_ENTRY')
        recordingMethodLabel = t('수동 입력');
      break;
    case 'UNKNOWN':
      if (!exclusionReason || record.pointExclusionReason !== 'RECORDING_METHOD_UNKNOWN')
        recordingMethodLabel = t('측정 방식 확인 불가');
      break;
  }

  // 배율 복귀 시 거리와 출처의 네이티브 글자 측정값도 함께 갱신한다.
  return (
    <View key={fontScale} style={styles.recordHero}>
      <View style={[styles.recordHeroTopRow, fontScale > 1.3 && styles.recordHeroTopRowExpanded]}>
        <View style={styles.distanceRow}>
          <Text
            style={styles.distanceValue}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {distance.value}
          </Text>
          <Text style={styles.distanceUnit} numberOfLines={1}>
            {distance.unit}
          </Text>
        </View>
        <RunningRecordSource record={record} variant="detail" />
      </View>
      {recordingMethodLabel ? <Text style={styles.splitMeta}>{recordingMethodLabel}</Text> : null}
      {exclusionReason ? <Text style={styles.distanceCaption}>{exclusionReason}</Text> : null}
    </View>
  );
}

function StatsGrid({ record }: RunningRecordSummaryProps) {
  const t = useAppTranslation();
  const { fontScale } = useWindowDimensions();
  const isLargeText = fontScale > 1.3;
  const heartRate = RunningStatusFormat.heartRate(record.heartRate, {
    includeUnit: false,
  });
  const cadence = RunningStatusFormat.cadence(record.cadence, {
    includeUnit: false,
  });
  const calories = RunningStatusFormat.calories(record.calorie, {
    includeUnit: false,
  });

  return (
    <View style={styles.statsGrid}>
      <View style={[styles.metricTopRow, isLargeText && styles.metricRowStacked]}>
        <MetricCard
          stacked={isLargeText}
          label={t('총 시간')}
          value={formatDurationMetric(record.durationSec)}
        />
        <MetricCard
          stacked={isLargeText}
          label={t('평균 페이스')}
          value={formatPaceMetric(calculateAveragePace(record))}
          unit="/km"
        />
        <MetricCard stacked={isLargeText} label={t('칼로리')} value={calories} unit="kcal" />
      </View>
      <View style={[styles.metricBottomRow, isLargeText && styles.metricRowStacked]}>
        <MetricCard stacked={isLargeText} label={t('평균 심박')} value={heartRate} unit="bpm" />
        <MetricCard stacked={isLargeText} label={t('케이던스')} value={cadence} unit="spm" />
      </View>
    </View>
  );
}

interface MetricCardProps {
  stacked: boolean;
  label: string;
  value: string;
  unit?: string | undefined;
}

function MetricCard({ stacked, label, value, unit }: MetricCardProps) {
  useAppLanguage();
  const displayUnit = value === '--' ? undefined : unit;

  return (
    <Card
      style={[styles.metricCard, stacked && styles.metricCardStacked]}
      accessible
      accessibilityLabel={`${label} ${value}${displayUnit ? ` ${displayUnit}` : ''}`}
    >
      <Text style={styles.metricLabel}>{label}</Text>
      <View style={styles.metricValueRow}>
        <Text
          style={styles.metricValue}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          {value}
        </Text>
        {displayUnit ? <Text style={styles.metricUnit}>{displayUnit}</Text> : null}
      </View>
    </Card>
  );
}

const formatDurationMetric = (seconds: number): string => {
  return RunningStatusFormat.duration(seconds);
};

const formatPaceMetric = (paceMinPerKm: number): string => {
  return RunningStatusFormat.pace(paceMinPerKm, { includeUnit: false });
};

const styles = StyleSheet.create({
  splitMeta: {
    fontSize: UI.label,
    lineHeight: 16,
    fontWeight: '600',
    color: '#657067',
  },
  recordHero: {
    marginHorizontal: UI.margin,
    marginTop: 18,
  },
  recordHeroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  recordHeroTopRowExpanded: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  distanceRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    flexShrink: 1,
    minWidth: 0,
  },
  distanceValue: {
    flexShrink: 1,
    fontSize: 46,
    lineHeight: 55,
    fontWeight: '800',
    color: '#102318',
  },
  distanceUnit: {
    marginLeft: 8,
    marginBottom: 8,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    color: '#102318',
  },
  distanceCaption: {
    marginTop: 2,
    fontSize: UI.body,
    lineHeight: 20,
    fontWeight: '500',
    color: '#657067',
  },
  statsGrid: {
    paddingHorizontal: UI.margin,
    gap: UI.gap,
    marginTop: 18,
  },
  metricTopRow: {
    minHeight: 100,
    flexDirection: 'row',
    gap: UI.space,
  },
  metricBottomRow: {
    minHeight: 84,
    flexDirection: 'row',
    gap: UI.space,
  },
  metricRowStacked: {
    flexDirection: 'column',
  },
  metricCard: {
    flexGrow: 1,
    width: 0,

    padding: UI.space,
    justifyContent: 'center',
  },
  metricCardStacked: {
    flexGrow: 0,
    width: '100%',
  },
  metricLabel: {
    fontSize: UI.label,
    lineHeight: 14,
    fontWeight: '400',
    color: '#657067',
  },
  metricValueRow: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  metricValue: {
    flexShrink: 1,
    fontSize: UI.title,
    lineHeight: 19,
    fontWeight: '700',
    color: '#102318',
  },
  metricUnit: {
    marginLeft: 3,
    marginBottom: 2,
    fontSize: UI.label,
    lineHeight: 14,
    fontWeight: '400',
    color: '#657067',
  },
});
