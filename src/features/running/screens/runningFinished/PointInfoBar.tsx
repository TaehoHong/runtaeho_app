import { useAppTranslation } from '~/i18n';
import React from 'react';
import { PRIMARY, GREY } from '~/shared/styles';
import { View, StyleSheet } from 'react-native';
import { NativeText as Text } from '~/shared/components/typography';
import { Icon } from '~/shared/components/ui';
import { RunningStatusFormat } from '~/shared/utils/formatters';
import { getNumberFontStyle } from '~/shared/components/typography/fontUtils';

interface PointInfoBarProps {
  earnedPoints: number;
  isSettlementPending?: boolean;
  totalPoints: number;
}

/**
 * 포인트 정보 바 컴포넌트
 * 획득 포인트와 보유 포인트를 표시
 */
export const PointInfoBar: React.FC<PointInfoBarProps> = ({
  earnedPoints,
  isSettlementPending = false,
  totalPoints,
}) => {
  const t = useAppTranslation();
  return (
    <View style={styles.container}>
      {/* 획득 포인트 */}
      <View style={[styles.section, isSettlementPending && styles.pending]}>
        <Text style={[styles.label, isSettlementPending && styles.pendingLabel]}>
          {isSettlementPending ? t('정산 예정') : t('획득 포인트')}
        </Text>
        {!isSettlementPending && <Icon name="point" size={16} />}
        <Text style={styles.earnedPointsValue}>
          {RunningStatusFormat.points(earnedPoints, { signed: !isSettlementPending })}
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>{t('보유 포인트')}</Text>
        {!isSettlementPending && <Icon name="point" size={16} />}
        <Text style={[styles.totalPointsValue, isSettlementPending && styles.pendingBalance]}>
          {RunningStatusFormat.points(totalPoints, { useGrouping: true })}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: GREY.WHITE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 6,
    gap: 12,
    minHeight: 44,
    marginHorizontal: -16,
  },
  section: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  label: {
    fontFamily: 'Pretendard',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    color: GREY[700],
  },
  pending: {
    backgroundColor: PRIMARY[50],
    borderRadius: 8,
    minHeight: 32,
  },
  pendingLabel: { fontSize: 13, color: PRIMARY[950] },
  pendingBalance: { color: GREY[900] },
  earnedPointsValue: {
    fontSize: 16,
    ...getNumberFontStyle('700'),
    letterSpacing: -0.3,
    lineHeight: 20,
    color: PRIMARY[950],
  },
  totalPointsValue: {
    fontSize: 14,
    ...getNumberFontStyle('700'),
    letterSpacing: -0.3,
    lineHeight: 20,
    color: PRIMARY[950],
  },
});
