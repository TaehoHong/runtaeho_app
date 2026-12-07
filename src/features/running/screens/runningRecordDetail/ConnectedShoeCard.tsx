import { StyleSheet, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { GREY, PRIMARY } from '~/shared/styles';
import { Icon } from '~/shared/components/ui';
import { RunningStatusFormat } from '~/shared/utils/formatters';
import type { RunningRecord } from '../../models/RunningRecord';

interface ConnectedShoeCardProps {
  record: RunningRecord;
  variant: 'route' | 'noMap';
  onPress: () => void;
}

export function ConnectedShoeCard({ record, variant, onPress }: ConnectedShoeCardProps) {
  const t = useAppTranslation();
  const { fontScale } = useWindowDimensions();
  const connectedShoe = record.connectedShoe ?? null;
  const isConnected = connectedShoe !== null;

  return (
    <View
      style={[
        styles.connectedShoeCard,
        variant === 'route' ? styles.connectedShoeCardRoute : styles.connectedShoeCardNoMap,
        fontScale > 1.3 && styles.connectedShoeCardStacked,
      ]}
    >
      <View style={styles.connectedShoeIconBox}>
        <Icon name="shoe" size={37} />
      </View>
      <View style={[styles.connectedShoeInfo, fontScale > 1.3 && styles.connectedShoeInfoStacked]}>
        {connectedShoe ? (
          <>
            <View style={styles.connectedShoeBrandRow}>
              <Text style={styles.connectedShoeBrand}>{connectedShoe.brand}</Text>
              {connectedShoe.isMain ? (
                <View style={styles.connectedShoeMainBadge}>
                  <Text style={styles.connectedShoeMainBadgeText}>{t('현재 착용')}</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.connectedShoeModel} numberOfLines={1}>
              {connectedShoe.model}
            </Text>
            <Text style={styles.connectedShoeDistance}>
              {t('누적 거리 ')}
              {RunningStatusFormat.distance(connectedShoe.totalDistance, { fractionDigits: 1 })}
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.connectedShoeEmptyTitle} lineBreakStrategyIOS="hangul-word">
              {t('연결된 신발이 없어요')}
            </Text>
          </>
        )}
      </View>
      <TouchableOpacity
        style={[
          styles.connectedShoeAction,
          isConnected ? styles.connectedShoeChangeAction : styles.connectedShoeSelectAction,
        ]}
        onPress={onPress}
        activeOpacity={0.8}
        accessibilityRole="button"
      >
        <Text style={styles.connectedShoeActionText}>
          {isConnected ? t('변경') : t('신발 선택')}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  connectedShoeCard: {
    marginHorizontal: 16,
    minHeight: 112,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: GREY[200],
    borderRadius: 8,
    backgroundColor: GREY.WHITE,
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  connectedShoeCardStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 14,
  },
  connectedShoeCardRoute: {
    marginTop: 20,
  },
  connectedShoeCardNoMap: {
    marginTop: 24,
  },
  connectedShoeIconBox: {
    width: 58,
    height: 64,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: GREY[200],
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GREY[50],
  },
  connectedShoeInfo: {
    flex: 1,
    minWidth: 0,
    marginLeft: 14,
  },
  connectedShoeInfoStacked: {
    flex: 0,
    marginLeft: 0,
  },
  connectedShoeBrandRow: {
    minHeight: 20,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  connectedShoeBrand: {
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '500',
    color: '#657067',
  },
  connectedShoeMainBadge: {
    minHeight: 20,
    marginLeft: 7,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PRIMARY[50],
  },
  connectedShoeMainBadgeText: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '500',
    color: PRIMARY[950],
  },
  connectedShoeModel: {
    marginTop: 4,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '600',
    color: GREY[900],
  },
  connectedShoeDistance: {
    marginTop: 6,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
    color: '#657067',
  },
  connectedShoeEmptyTitle: {
    fontSize: 14,
    lineHeight: 17,
    fontWeight: '600',
    color: GREY[900],
  },
  connectedShoeAction: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PRIMARY[50],
  },
  connectedShoeChangeAction: {
    minWidth: 50,
  },
  connectedShoeSelectAction: {
    minWidth: 72,
  },
  connectedShoeActionText: {
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '600',
    color: PRIMARY[950],
  },
});
