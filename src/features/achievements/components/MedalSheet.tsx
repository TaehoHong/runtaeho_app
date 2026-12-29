import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { GREY, PRIMARY, sheetHandleStyle, sheetStyle, UI } from '~/shared/styles';
import {
  describeCategory,
  formatAchievementValue,
  getCategoryProgress,
  type AchievementCategory,
} from '../models/Achievement';
import { CABINET } from '../models/cabinetColors';
import { PixelMedal } from './PixelMedal';

interface MedalSheetProps {
  category: AchievementCategory;
  onClose: () => void;
}

export function MedalSheet({ category, onClose }: MedalSheetProps) {
  const t = useAppTranslation();
  const { bottom } = useSafeAreaInsets();
  const { code, value, stages } = category;
  const { name, unit, goal } = describeCategory(code, t);
  const { achieved, next, ratio } = getCategoryProgress(category);
  const titleStage = stages.find((stage) => !stage.isAchieved && stage.title);
  return (
    <Modal transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('닫기')}
        />
        <View style={styles.sheet} accessibilityViewIsModal onAccessibilityEscape={onClose}>
          <ScrollView
            contentContainerStyle={{ paddingBottom: Math.max(bottom, UI.margin) + UI.space }}
            bounces={false}
          >
            <View style={sheetHandleStyle} />
            <View style={styles.medal}>
              <PixelMedal code={code} stage={achieved} dot={7} />
            </View>
            <Text style={styles.name} accessibilityRole="header">
              {name}
            </Text>
            <Text style={styles.value}>
              {Number(formatAchievementValue(code, value)).toLocaleString('en-US')}
              {unit}
            </Text>
            {(code === 'RUNNING_COUNT' || code === 'SHOE') && (
              <Text style={styles.minimumDistance}>{t('1Km 이상만 인정')}</Text>
            )}
            {next ? (
              <View style={styles.progress}>
                <View
                  style={styles.bar}
                  accessibilityRole="progressbar"
                  accessibilityValue={{ min: 0, max: 100, now: Math.floor(ratio * 100) }}
                >
                  <View style={[styles.fill, { width: `${ratio * 100}%` }]} />
                </View>
                <View style={styles.next}>
                  <Text style={styles.nextGoal}>{goal(next.goal)}</Text>
                  <Text style={styles.reward}>+{next.rewardPoint.toLocaleString('en-US')}P</Text>
                </View>
              </View>
            ) : (
              <Text style={styles.complete}>{t('모든 메달을 모았어요')}</Text>
            )}
            <ScrollView
              horizontal
              style={styles.stages}
              contentContainerStyle={styles.stagesContent}
              showsHorizontalScrollIndicator={false}
            >
              {stages.map((stage, index) => (
                <View
                  key={stage.goal}
                  style={styles.stage}
                  accessible
                  accessibilityLabel={`${goal(stage.goal)}, ${
                    stage.isAchieved ? t('달성') : t('미달성')
                  }`}
                >
                  <PixelMedal code={code} stage={stage.isAchieved ? index + 1 : 0} dot={2.5} />
                  <Text style={[styles.stageGoal, !stage.isAchieved && styles.stageLocked]}>
                    {Number(formatAchievementValue(code, stage.goal)).toLocaleString('en-US')}
                  </Text>
                </View>
              ))}
            </ScrollView>
            {titleStage?.title && (
              <Text style={styles.title}>
                {goal(titleStage.goal)} · {t('칭호')} {t(titleStage.title)}
              </Text>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: UI.backdrop },
  sheet: { ...sheetStyle, maxHeight: '88%' },
  medal: { alignItems: 'center', marginTop: 1 },
  name: {
    fontSize: UI.body,
    lineHeight: 22,
    fontWeight: '500',
    color: GREY[700],
    textAlign: 'center',
    marginTop: 6,
  },
  value: { fontSize: 28, lineHeight: 36, fontWeight: '700', color: GREY[900], textAlign: 'center' },
  minimumDistance: {
    fontSize: UI.body,
    lineHeight: 23,
    color: GREY[700],
    textAlign: 'center',
    marginBottom: 4,
  },
  progress: { paddingHorizontal: UI.margin, marginTop: UI.gap, gap: 4 },
  bar: { height: 10, borderRadius: UI.radius, overflow: 'hidden', backgroundColor: GREY[100] },
  fill: { height: '100%', backgroundColor: UI.accent },
  next: { flexDirection: 'row', justifyContent: 'space-between', gap: UI.space },
  nextGoal: {
    flexShrink: 1,
    fontSize: UI.body,
    fontWeight: '500',
    lineHeight: 28,
    color: GREY[700],
  },
  reward: { fontSize: UI.body, lineHeight: 28, fontWeight: '700', color: PRIMARY[950] },
  complete: {
    fontSize: UI.body,
    fontWeight: '600',
    color: PRIMARY[950],
    textAlign: 'center',
    marginTop: UI.gap,
  },
  stages: { marginTop: 17, backgroundColor: CABINET.wall },
  stagesContent: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: UI.padding,
    paddingVertical: 12,
  },
  stage: { minWidth: 46, alignItems: 'center', gap: 3 },
  stageGoal: { fontSize: UI.label, lineHeight: 22, fontWeight: '700', color: GREY.WHITE },
  stageLocked: { color: CABINET.dimText },
  title: {
    fontSize: UI.body,
    lineHeight: 26,
    fontWeight: '600',
    color: GREY[900],
    textAlign: 'center',
    paddingHorizontal: UI.margin,
    marginTop: 13,
  },
});
