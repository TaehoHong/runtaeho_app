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
    <View style={[styles.container]}>
      {/* 획득 포인트 */}
      <View style={styles.section}>
        <Text style={styles.label}>{isSettlementPending ? t('정산 예정') : t('획득 포인트')}</Text>
        <View style={styles.pointContainer}>
          {/* 포인트 아이콘 - 임시로 동그라미 사용 */}
          <Icon name="point" size={16} />
          <View style={styles.earnedPointsWrapper}>
            <Text style={styles.earnedPointsValue}>
              {RunningStatusFormat.points(earnedPoints, { signed: !isSettlementPending })}
            </Text>
          </View>
        </View>
      </View>

      {/* 보유 포인트 */}
      <View style={styles.section}>
        <Text style={styles.label}>{t('보유 포인트')}</Text>
        <View style={styles.pointContainer}>
          {/* 포인트 아이콘 - 임시로 동그라미 사용 */}
          <Icon name="point" size={16} />
          <Text style={styles.totalPointsValue}>
            {RunningStatusFormat.points(totalPoints, { useGrouping: true })}
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: GREY[500],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingLeft: 32,
    paddingRight: 32,
    alignSelf: 'stretch',
    height: 44,
    marginHorizontal: -16,
  },
  section: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  label: {
    fontFamily: 'Pretendard',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    color: GREY.WHITE,
  },
  pointContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pointIcon: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: PRIMARY[500],
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: {
    fontSize: 10,
    fontWeight: '700',
    color: GREY.WHITE,
  },
  earnedPointsWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  earnedPointsValue: {
    fontSize: 13,
    ...getNumberFontStyle('700'),
    lineHeight: 14,
    color: PRIMARY[500],
    letterSpacing: -0.3,
  },
  totalPointsValue: {
    fontSize: 13,
    ...getNumberFontStyle('700'),
    lineHeight: 14,
    color: PRIMARY[500],
    letterSpacing: -0.3,
  },
});
