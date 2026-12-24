import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { GREY, PRIMARY } from '~/shared/styles';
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
            contentContainerStyle={{ paddingBottom: Math.max(bottom, 20) }}
            bounces={false}
          >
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
                {goal(titleStage.goal)} · {t('칭호')}{' '}
                <Text style={styles.titleName}>{t(titleStage.title)}</Text>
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
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 0, 0, 0.45)' },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
    backgroundColor: GREY.WHITE,
  },
  medal: { alignItems: 'center', paddingTop: 28 },
  name: { fontSize: 15, lineHeight: 22, color: GREY[700], textAlign: 'center', marginTop: 14 },
  value: { fontSize: 28, lineHeight: 36, fontWeight: '700', color: GREY[900], textAlign: 'center' },
  minimumDistance: {
    fontSize: 12,
    lineHeight: 18,
    color: GREY[600],
    textAlign: 'center',
    marginTop: 4,
  },
  progress: { paddingHorizontal: 24, marginTop: 18, gap: 8 },
  bar: { height: 12, backgroundColor: GREY[100] },
  fill: { height: '100%', backgroundColor: PRIMARY[600] },
  next: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  nextGoal: { flexShrink: 1, fontSize: 14, color: GREY[700] },
  reward: { fontSize: 14, fontWeight: '700', color: PRIMARY[950] },
  complete: {
    fontSize: 15,
    fontWeight: '600',
    color: PRIMARY[950],
    textAlign: 'center',
    marginTop: 12,
  },
  stages: { marginTop: 22, backgroundColor: CABINET.wall },
  stagesContent: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  stage: { minWidth: 46, alignItems: 'center', gap: 6 },
  stageGoal: { fontSize: 13, fontWeight: '700', color: GREY.WHITE },
  stageLocked: { color: CABINET.dimText },
  title: {
    fontSize: 14,
    lineHeight: 20,
    color: GREY[700],
    textAlign: 'center',
    paddingHorizontal: 24,
    marginTop: 16,
  },
  titleName: { fontWeight: '700', color: GREY[900] },
});
