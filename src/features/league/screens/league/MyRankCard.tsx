import { Card } from '~/shared/components/ui/Card';
import { useAppTranslation } from '~/i18n';
/**
 * MyRankCard Component
 * 내 순위 정보 카드
 */

import { StyleSheet, View } from 'react-native';
import { NativeText as Text } from '~/shared/components/typography';
import { UI, GREY, RED } from '~/shared/styles';
import type { PromotionStatus } from '../../models/League';

interface MyRankCardProps {
  myRank: number;
  totalParticipants: number;
  myDistanceFormatted: string;
  promotionCutRank: number;
  relegationCutRank: number;
  promotionStatus: PromotionStatus;
  progressPosition: number; // 0~1 비율
  expanded?: boolean;
}

export const MyRankCard = ({
  myRank,
  totalParticipants,
  myDistanceFormatted,
  promotionCutRank,
  relegationCutRank,
  progressPosition,
  expanded = false,
}: MyRankCardProps) => {
  const t = useAppTranslation();
  // 강등이 없는 티어인지 확인 (BRONZE 등 최하위 티어)
  const hasNoRelegation = relegationCutRank > totalParticipants;

  // 프로그레스 바 영역 비율 계산
  const promotionZoneWidth = (promotionCutRank / totalParticipants) * 100;
  const relegationZoneWidth = hasNoRelegation
    ? 0
    : ((totalParticipants - relegationCutRank + 1) / totalParticipants) * 100;
  const markerPosition = progressPosition * 100;

  return (
    <Card style={styles.container}>
      {/* 내 순위 */}
      <View style={[styles.row, expanded && styles.rowExpanded]}>
        <View style={[styles.rankSection, expanded && styles.rankSectionExpanded]}>
          <Text style={styles.label}>{t('내 순위')}</Text>
          <View style={styles.rankDisplay}>
            <Text style={styles.rankNumber}>{myRank}</Text>
            <Text style={styles.rankNumber}>{t('위')}</Text>
            <Text style={styles.totalParticipants}>
              / {totalParticipants}
              {t('명')}
            </Text>
          </View>
        </View>

        {/* 주간 거리 */}
        <View style={[styles.distanceSection, expanded && styles.distanceSectionExpanded]}>
          <Text style={styles.label}>{t('주간 거리')}</Text>
          <Text
            style={styles.distanceValue}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {myDistanceFormatted}
          </Text>
        </View>
      </View>

      {/* 프로그레스 바 */}
      <View style={styles.progressBarContainer}>
        <View style={styles.progressBarBg}>
          {/* 승격 영역 */}
          <View style={[styles.promotionZone, { width: `${promotionZoneWidth}%` }]} />
          {/* 강등 영역 (강등이 있는 티어에서만 표시) */}
          {!hasNoRelegation && (
            <View style={[styles.relegationZone, { width: `${relegationZoneWidth}%` }]} />
          )}
          {/* 내 위치 마커 */}
          <View style={[styles.myPositionMarker, { left: `${markerPosition}%` }]} />
        </View>

        {/* 레이블 */}
        <View style={[styles.progressLabels, expanded && styles.progressLabelsExpanded]}>
          <Text style={styles.legendLabel}>{t('승격 (상위 30%)')}</Text>
          <Text style={styles.legendLabel}>{t('유지')}</Text>
          {!hasNoRelegation && <Text style={styles.legendLabel}>{t('강등 (하위 20%)')}</Text>}
        </View>
      </View>
    </Card>
  );
};

const styles = StyleSheet.create({
  container: {
    marginHorizontal: UI.margin,
    marginTop: UI.gap,
    minHeight: 128,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  rankSection: {
    flexGrow: 1,
    width: 0,
  },
  rowExpanded: {
    flexDirection: 'column',
    gap: UI.gap,
  },
  rankSectionExpanded: {
    flexGrow: 0,
    width: '100%',
  },
  distanceSectionExpanded: {
    alignItems: 'flex-start',
    width: '100%',
  },
  distanceSection: {
    alignItems: 'flex-end',
  },
  label: {
    fontSize: UI.label,
    fontFamily: 'Pretendard-SemiBold',
    fontWeight: '600',
    color: GREY[500],
    marginBottom: 2,
  },
  rankDisplay: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
  },
  rankNumber: {
    fontSize: 24,
    lineHeight: 30,
    fontFamily: 'Pretendard-Bold',
    fontWeight: '700',
    color: GREY[900],
  },
  totalParticipants: {
    fontSize: UI.body,
    fontFamily: 'Pretendard-Medium',
    fontWeight: '500',
    color: GREY[500],
    marginLeft: 4,
  },
  distanceValue: {
    fontSize: 24,
    fontFamily: 'Pretendard-Bold',
    fontWeight: '700',
    color: UI.accent,
  },
  progressBarContainer: {
    marginTop: 16,
  },
  progressBarBg: {
    height: 8,
    backgroundColor: GREY[100],
    borderRadius: 4,
    position: 'relative',
    overflow: 'visible',
  },
  promotionZone: {
    position: 'absolute',
    left: 0,
    top: 0,
    height: 8,
    backgroundColor: UI.accent,
    borderTopLeftRadius: 4,
    borderBottomLeftRadius: 4,
  },
  relegationZone: {
    position: 'absolute',
    right: 0,
    top: 0,
    height: 8,
    backgroundColor: RED[400],
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  myPositionMarker: {
    position: 'absolute',
    top: -3,
    width: 14,
    height: 14,
    backgroundColor: '#01ABC5',
    borderWidth: 2,
    borderColor: GREY.WHITE,
    borderRadius: 7,
    marginLeft: -7,
  },
  progressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: UI.space,
  },
  progressLabelsExpanded: {
    flexDirection: 'column',
    gap: 6,
  },
  legendLabel: {
    fontSize: UI.label,
    fontFamily: 'Pretendard-Medium',
    fontWeight: '500',
    flexShrink: 1,
    lineHeight: 18,
    color: GREY[600],
  },
});
