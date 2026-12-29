import { StyleSheet, View } from 'react-native';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { GREY } from '~/shared/styles';
import { formatDistance, type LeagueResult } from '../../models/League';
import { useResultSceneLayout } from './resultSceneLayout';

const FRAME = '#25224D';
const PANEL = '#343066';
const LIT = '#B8F23A';

interface ResultScoreboardProps {
  result: LeagueResult;
}

export function ResultScoreboard({ result }: ResultScoreboardProps) {
  const t = useAppTranslation();
  const { boardScale: scale, boardTop: top } = useResultSceneLayout();
  const rank = result.finalRank + t('위');
  const participants = result.totalParticipants + t('명');
  const distance = formatDistance(result.totalDistance);
  const label = `${t('최종 순위')} ${rank} / ${participants}, ${t('총 거리')} ${distance}`;
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[styles.frame, { top, left: 18 * scale, transform: [{ scale }] }]}
    >
      <View style={styles.crossbar} />
      <View style={[styles.leg, { left: 17 }]} />
      <View style={[styles.leg, { right: 17 }]} />
      <View style={styles.panel}>
        <Text allowFontScaling={false} style={styles.title}>
          {t('최종 순위')}
        </Text>
        <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={styles.rank}>
          {rank}
        </Text>
        <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={styles.count}>
          / {participants}
        </Text>
        <View style={styles.separator} />
        <Text allowFontScaling={false} style={styles.distanceLabel}>
          {t('총 거리')}
        </Text>
        <Text
          allowFontScaling={false}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={styles.distance}
        >
          {distance}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    position: 'absolute',
    width: 152,
    height: 188,
    transformOrigin: 'top left',
    padding: 6,
  },
  crossbar: { position: 'absolute', left: 0, right: 0, top: 6, bottom: 6, backgroundColor: FRAME },
  leg: { position: 'absolute', width: 9, height: 19, top: 188, backgroundColor: FRAME },
  panel: {
    backgroundColor: PANEL,
    borderColor: FRAME,
    borderTopWidth: 6,
    borderBottomWidth: 6,
    marginVertical: -6,
    paddingHorizontal: 8,
    paddingTop: 11,
    flex: 1,
  },
  title: {
    color: GREY.WHITE,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    textAlign: 'center',
  },
  rank: { color: LIT, fontSize: 35, lineHeight: 44, fontWeight: '800', textAlign: 'center' },
  count: {
    color: GREY.WHITE,
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '500',
    textAlign: 'center',
  },
  separator: { height: 1, backgroundColor: '#65628F', marginHorizontal: 8, marginVertical: 9 },
  distanceLabel: {
    color: GREY.WHITE,
    fontSize: 13,
    lineHeight: 20,
    fontWeight: '500',
    textAlign: 'center',
  },
  distance: {
    color: GREY.WHITE,
    fontSize: 22,
    lineHeight: 32,
    fontWeight: '700',
    textAlign: 'center',
  },
});
