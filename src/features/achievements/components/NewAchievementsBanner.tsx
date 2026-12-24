import { useIsFocused } from 'expo-router/react-navigation';
import { useEffect } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { useAppTranslation } from '~/i18n';
import { NativeText as Text } from '~/shared/components/typography';
import { getNewMedals, type AchievementCheck } from '../models/Achievement';
import { CABINET } from '../models/cabinetColors';
import { markNoticeShown } from '../services/achievementNotices';
import { PixelMedal } from './PixelMedal';

const MAX_MEDALS = 4;
const PIXEL = 5;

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
  const medals = getNewMedals(result.achievements);
  const points = `+${result.rewardPoint.toLocaleString('en-US')}P`;
  const titles = result.titles.map((title) => t(title)).join(', ');
  const label = t('업적 {{count}}개 달성', { count: result.achievements.length });
  return (
    <View
      style={styles.banner}
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={[label, points, titles && t('새 칭호 {{titles}}', { titles })]
        .filter(Boolean)
        .join(', ')}
    >
      <View style={[styles.frame, styles.frameTall]} />
      <View style={[styles.frame, styles.frameWide]} />
      <View style={styles.panel}>
        <View style={styles.row}>
          {medals.slice(0, MAX_MEDALS).map(({ code, stage }) => (
            <PixelMedal key={code} code={code} stage={stage} dot={2.5} />
          ))}
          <Text
            style={styles.points}
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.2}
          >
            {points}
          </Text>
        </View>
        {titles ? (
          <Text style={styles.title} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {titles}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { alignSelf: 'center', maxWidth: '100%' },
  frame: { position: 'absolute', backgroundColor: CABINET.frame },
  frameTall: { top: 0, bottom: 0, left: PIXEL, right: PIXEL },
  frameWide: { top: PIXEL, bottom: PIXEL, left: 0, right: 0 },
  panel: {
    margin: PIXEL,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 6,
    alignItems: 'center',
    backgroundColor: CABINET.wall,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  points: { flexShrink: 1, fontFamily: 'Cafe24PROUP', fontSize: 24, color: CABINET.gold },
  title: { fontFamily: 'Cafe24PROUP', fontSize: 15, color: '#FFFFFF' },
});
