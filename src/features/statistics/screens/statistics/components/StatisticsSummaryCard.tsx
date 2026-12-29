import { Card } from '~/shared/components/ui/Card';
import { useAppTranslation } from '~/i18n';
/**
 * Statistics Summary Card Component
 * Figma: Frame 637886 (20, 445, 335x70)
 *
 * 선택 기간의 총 거리를 대표 지표로 표시:
 * - 총 거리 (km)
 * - 러닝 횟수
 * - 평균 페이스
 */

import React from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import { GREY, UI } from '~/shared/styles';
import { RunningStatusFormat } from '~/shared/utils/formatters';
import { getNumberFontStyle } from '~/shared/components/typography/fontUtils';

interface StatisticsSummaryCardProps {
  distanceOnly?: boolean;
  runCount: number;
  totalDistance: number; // 미터 단위
  averagePace: number; // 초/미터 또는 분/km
}

export const StatisticsSummaryCard: React.FC<StatisticsSummaryCardProps> = ({
  distanceOnly = false,
  runCount,
  totalDistance,
  averagePace,
}) => {
  const t = useAppTranslation();
  const { fontScale } = useWindowDimensions();
  const isLargeText = fontScale > 1.3;
  const distance = RunningStatusFormat.distanceParts(totalDistance);
  const pace = RunningStatusFormat.pace(averagePace);

  return (
    <Card style={[styles.container, !distanceOnly && styles.summary]}>
      {!distanceOnly && <View style={styles.accent} />}
      <Text style={styles.label}>{t('총 거리')}</Text>
      <View style={styles.distanceRow} accessible accessibilityLabel={distance.text}>
        <Text
          style={styles.distanceValue}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.72}
        >
          {distance.value}
        </Text>
        <Text style={styles.distanceUnit}>{distance.unit}</Text>
      </View>

      {!distanceOnly && (
        <View style={[styles.secondaryRow, isLargeText && styles.secondaryRowStacked]}>
          <View style={[styles.secondaryItem, isLargeText && styles.secondaryItemStacked]}>
            <Text style={styles.secondaryLabel}>{t('러닝')}</Text>
            <Text style={styles.secondaryValue}>
              {runCount}
              {t('회')}
            </Text>
          </View>
          <View style={[styles.divider, isLargeText && styles.dividerStacked]} />
          <View style={[styles.secondaryItem, isLargeText && styles.secondaryItemStacked]}>
            <Text style={styles.secondaryLabel}>{t('평균 페이스')}</Text>
            <Text style={styles.secondaryValue}>{pace}</Text>
          </View>
        </View>
      )}
    </Card>
  );
};

const styles = StyleSheet.create({
  container: {
    minHeight: 116,
    marginHorizontal: UI.margin,
  },
  summary: { minHeight: 199 },
  accent: {
    width: 28,
    height: 4,
    marginBottom: 12,
    borderRadius: 2,
    backgroundColor: UI.accent,
  },
  label: {
    fontSize: UI.label,
    lineHeight: 18,
    fontWeight: '400',
    color: GREY[500],
  },
  distanceRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: 4,
  },
  distanceValue: {
    flexShrink: 1,
    fontSize: 52,
    lineHeight: 60,
    ...getNumberFontStyle('800'),
    color: GREY[900],
  },
  distanceUnit: {
    marginLeft: UI.space,
    marginBottom: 8,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    color: GREY[900],
  },
  secondaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: GREY[100],
  },
  secondaryItem: {
    flexGrow: 1,
    width: 0,
  },
  secondaryRowStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  secondaryItemStacked: {
    flexGrow: 0,
    width: '100%',
  },
  secondaryLabel: {
    fontSize: UI.label,
    fontWeight: '400',
    color: GREY[500],
  },
  secondaryValue: {
    marginTop: 3,
    fontSize: UI.body,
    lineHeight: 20,
    ...getNumberFontStyle('600'),
    color: GREY[900],
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: 30,
    marginHorizontal: UI.padding,
    backgroundColor: GREY[100],
  },
  dividerStacked: {
    width: '100%',
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 0,
    marginVertical: 16,
  },
});
