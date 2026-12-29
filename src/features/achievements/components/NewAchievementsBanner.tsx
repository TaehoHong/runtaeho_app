import { Card } from '~/shared/components/ui/Card';
import { useIsFocused } from 'expo-router/react-navigation';
import { useEffect } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { GREY, PRIMARY, UI } from '~/shared/styles';
import { getNewMedals, type AchievementCheck } from '../models/Achievement';
import { MEDAL_SIZE } from '../models/medalArt';
import { markNoticeShown } from '../services/achievementNotices';
import { PixelMedal } from './PixelMedal';

const MAX_MEDALS = 4;
const MEDAL_WIDTH = 38;

export function NewAchievementsBanner({
  result,
  session,
}: {
  result: AchievementCheck;
  session: SessionSnapshot;
}) {
  const t = useAppTranslation();
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    const acknowledge = () => {
      if (!isSessionCurrent(session)) return;
      void markNoticeShown(session, result).catch(() =>
        console.warn('[Achievements] Notice not saved'),
      );
    };
    if (AppState.currentState === 'active') return acknowledge();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      subscription.remove();
      acknowledge();
    });
    return () => subscription.remove();
  }, [focused, result, session]);
  const medals = getNewMedals(result.achievements).slice(0, MAX_MEDALS);
  const points = result.rewardPoint.toLocaleString('en-US');
  const titles = result.titles.map((title) => t(title)).join(', ');
  const label = t('업적 {{count}}개 달성', {
    count: result.achievements.length,
  });
  return (
    <Card
      style={styles.banner}
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={[label, `+${points}P`, titles && t('새 칭호 {{titles}}', { titles })]
        .filter(Boolean)
        .join(', ')}
    >
      <View style={styles.medals}>
        {medals.map(({ code, stage }, index) => (
          <View key={code} style={index < medals.length - 1 && styles.overlap}>
            <PixelMedal code={code} stage={stage} dot={MEDAL_WIDTH / MEDAL_SIZE} />
          </View>
        ))}
      </View>
      <View style={styles.details}>
        <Text
          style={titles ? styles.count : styles.title}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.2}
        >
          {label}
        </Text>
        {titles ? (
          <Text style={styles.title} numberOfLines={2} maxFontSizeMultiplier={1.2}>
            {titles}
          </Text>
        ) : null}
      </View>
      <Text
        style={styles.points}
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={1.2}
      >
        {`+${points} P`}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 72,
    marginHorizontal: 4,
    paddingVertical: 13,
  },
  medals: { flexDirection: 'row', maxWidth: '36%', marginRight: UI.gap },
  overlap: { width: 24, flexShrink: 1 },
  details: { flex: 1, marginRight: UI.space },
  count: {
    fontSize: UI.label,
    lineHeight: 20,
    fontWeight: '500',
    color: GREY[700],
  },
  title: {
    fontSize: UI.title,
    lineHeight: 26,
    fontWeight: '700',
    color: GREY[900],
  },
  points: {
    maxWidth: '32%',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'right',
    color: PRIMARY[950],
  },
});
