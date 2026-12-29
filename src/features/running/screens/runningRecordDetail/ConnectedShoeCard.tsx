import { Card } from '~/shared/components/ui/Card';
import { StyleSheet, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { GREY, PRIMARY, UI } from '~/shared/styles';
import { Icon } from '~/shared/components/ui';
import { RunningStatusFormat } from '~/shared/utils/formatters';
import type { RunningRecord } from '../../models/RunningRecord';

interface ConnectedShoeCardProps {
  record: RunningRecord;
  onPress: () => void;
}

export function ConnectedShoeCard({ record, onPress }: ConnectedShoeCardProps) {
  const t = useAppTranslation();
  const { fontScale } = useWindowDimensions();
  const connectedShoe = record.connectedShoe ?? null;
  const isConnected = connectedShoe !== null;

  return (
    <Card style={[styles.connectedShoeCard, fontScale > 1.3 && styles.connectedShoeCardStacked]}>
      <View style={styles.connectedShoeIconBox}>
        {isConnected ? (
          <Svg
            width={36}
            height={36}
            viewBox="0 0 24 24"
            fill="none"
            stroke={UI.accent}
            strokeWidth={1.8}
            strokeLinecap="round"
            accessible={false}
          >
            <Path d="M4 13c0-1.8-1-2.8-1-5 0-3.5 2-6 4.5-6C9.3 2 10 3.5 10 5.5c0 3-2 5.5-2 7.5v3a2 2 0 0 1-4 0Z M4 13h4" />
            <Path d="M20 17c0-1.8 1-2.8 1-5 0-3.5-2-6-4.5-6C14.7 6 14 7.5 14 9.5c0 3 2 5.5 2 7.5v3a2 2 0 0 0 4 0Z M16 17h4" />
          </Svg>
        ) : (
          <Icon name="shoe" size={37} />
        )}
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
              {RunningStatusFormat.distance(connectedShoe.totalDistance, {
                fractionDigits: 1,
              })}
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
        style={styles.connectedShoeAction}
        onPress={onPress}
        activeOpacity={0.8}
        accessibilityRole="button"
      >
        <Text style={styles.connectedShoeActionText}>
          {isConnected ? t('변경') : t('신발 선택')}
        </Text>
      </TouchableOpacity>
    </Card>
  );
}

const styles = StyleSheet.create({
  connectedShoeCard: {
    marginHorizontal: UI.margin,
    marginTop: UI.margin,
    minHeight: 112,
    borderWidth: 0.5,
    borderColor: GREY[200],
    flexDirection: 'row',
    alignItems: 'center',
  },
  connectedShoeCardStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 14,
  },
  connectedShoeIconBox: {
    width: 58,
    height: 64,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: GREY[200],
    borderRadius: UI.radius,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GREY[50],
  },
  connectedShoeInfo: {
    flex: 1,
    minWidth: 0,
    marginLeft: UI.space,
  },
  connectedShoeInfoStacked: {
    flex: 0,
    marginLeft: 0,
  },
  connectedShoeBrandRow: {
    minHeight: 22,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  connectedShoeBrand: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: '#657067',
  },
  connectedShoeMainBadge: {
    minHeight: 22,
    minWidth: 58,
    marginLeft: UI.space,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 11,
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
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
    color: GREY[900],
  },
  connectedShoeDistance: {
    marginTop: 6,
    fontSize: UI.body,
    lineHeight: 17,
    fontWeight: '500',
    color: '#657067',
  },
  connectedShoeEmptyTitle: {
    fontSize: UI.body,
    lineHeight: 17,
    fontWeight: '600',
    color: GREY[900],
  },
  connectedShoeAction: {
    minHeight: 44,
    minWidth: 72,
    paddingHorizontal: UI.space,
    paddingVertical: 8,
    borderRadius: UI.radius,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PRIMARY[50],
  },
  connectedShoeActionText: {
    fontSize: UI.label,
    lineHeight: 15,
    fontWeight: '600',
    color: PRIMARY[950],
  },
});
