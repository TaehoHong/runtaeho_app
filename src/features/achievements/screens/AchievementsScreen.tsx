import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTranslation } from '~/i18n';
import { fitDot, PixelNumber } from '~/shared/components/pixel/PixelNumber';
import { Text } from '~/shared/components/typography';
import { ICONS } from '~/shared/constants/images';
import { GREY, PRIMARY } from '~/shared/styles';
import { MedalSheet } from '../components/MedalSheet';
import { NewAchievementsBanner } from '../components/NewAchievementsBanner';
import { PixelMedal } from '../components/PixelMedal';
import { useAchievementCheck } from '../hooks/useAchievementCheck';
import {
  describeCategory,
  formatAchievementValue,
  getCategoryProgress,
  type AchievementCategory,
} from '../models/Achievement';
import { CABINET } from '../models/cabinetColors';
import { MEDAL_SIZE } from '../models/medalArt';
import { useAchievementSession, useMyAchievements } from '../queries/achievementQueries';

const PER_SHELF = 3;
const MAX_SLOTS = 7;
const RUNNER_FRAMES = 8;
const RUNNER_SIZE = 112;

export function AchievementsScreen() {
  const t = useAppTranslation();
  const { bottom } = useSafeAreaInsets();
  const session = useAchievementSession();
  const { data, isError, refetch } = useMyAchievements(session);
  const news = useAchievementCheck(session, 'cabinet');
  const [openCode, setOpenCode] = useState<string | null>(null);
  const categories = data?.categories ?? [];
  const opened = categories.find(({ code }) => code === openCode);
  const shelves = Array.from({ length: Math.ceil(categories.length / PER_SHELF) }, (_, index) =>
    categories.slice(index * PER_SHELF, (index + 1) * PER_SHELF),
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Pressable
          style={styles.headerSide}
          accessibilityRole="button"
          accessibilityLabel={t('뒤로 가기')}
          onPress={() => router.back()}
        >
          <Ionicons name="chevron-back" size={24} color={GREY[900]} />
        </Pressable>
        <Text style={styles.heading} accessibilityRole="header">
          {t('업적')}
        </Text>
        <View style={[styles.headerSide, styles.headerCount]}>
          {data && (
            <Text style={styles.count} maxFontSizeMultiplier={1.3}>
              {data.achievedCount} / {data.totalCount}
            </Text>
          )}
        </View>
      </View>
      {data ? (
        <ScrollView style={styles.cabinet} contentContainerStyle={{ paddingBottom: bottom }}>
          {news && (
            <View style={styles.news}>
              <NewAchievementsBanner result={news} session={session} />
            </View>
          )}
          {shelves.map((shelf) => (
            <Shelf key={shelf[0]!.code} medals={shelf} onOpen={setOpenCode} />
          ))}
        </ScrollView>
      ) : (
        <View style={[styles.cabinet, styles.status]}>
          {isError ? (
            <>
              <Text style={styles.statusText}>{t('업적을 불러오지 못했어요')}</Text>
              <Pressable
                style={styles.retry}
                accessibilityRole="button"
                onPress={() => void refetch()}
              >
                <Text style={styles.retryText}>{t('다시 시도')}</Text>
              </Pressable>
            </>
          ) : (
            <ActivityIndicator color={CABINET.gold} />
          )}
        </View>
      )}
      {opened && <MedalSheet category={opened} onClose={() => setOpenCode(null)} />}
    </SafeAreaView>
  );
}

interface ShelfProps {
  medals: AchievementCategory[];
  onOpen: (code: string) => void;
}

function Shelf({ medals, onOpen }: ShelfProps) {
  const { width } = useWindowDimensions();
  const dot = fitDot(Math.min(8, (width / PER_SHELF - 24) / MEDAL_SIZE));
  return (
    <View>
      <View style={styles.shelf}>
        {medals.map((category) => (
          <ShelfMedal key={category.code} category={category} dot={dot} onOpen={onOpen} />
        ))}
        {medals.length < PER_SHELF && (
          <View style={styles.slot} accessible={false}>
            <View style={styles.runner}>
              <Image source={ICONS.avatar} style={styles.runnerStrip} resizeMode="stretch" />
            </View>
          </View>
        )}
        {medals.length < PER_SHELF - 1 && <View style={styles.slot} />}
      </View>
      <View style={styles.plank}>
        {medals.map((category) => (
          <StageMarks key={category.code} category={category} />
        ))}
        {medals.length < PER_SHELF && <View style={{ flex: PER_SHELF - medals.length }} />}
      </View>
      <View style={styles.plankShadow} />
    </View>
  );
}

interface ShelfMedalProps {
  category: AchievementCategory;
  dot: number;
  onOpen: (code: string) => void;
}

function ShelfMedal({ category, dot, onOpen }: ShelfMedalProps) {
  const t = useAppTranslation();
  const { code, value, stages } = category;
  const { name, unit } = describeCategory(code, t);
  const { achieved } = getCategoryProgress(category);
  const amount = formatAchievementValue(code, value);
  const color = achieved > 0 ? GREY.WHITE : CABINET.dimText;
  return (
    <Pressable
      style={({ pressed }) => [styles.slot, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${amount}${unit}, ${t('{{total}}단계 중 {{stage}}단계', {
        total: stages.length,
        stage: achieved,
      })}`}
      onPress={() => onOpen(code)}
    >
      <View style={styles.amount}>
        <PixelNumber value={amount} color={color} dot={2.5} />
        {unit ? (
          <Text style={[styles.unit, { color }]} maxFontSizeMultiplier={1.2}>
            {unit}
          </Text>
        ) : null}
      </View>
      <PixelMedal code={code} stage={achieved} dot={dot} />
    </Pressable>
  );
}

function StageMarks({ category }: { category: AchievementCategory }) {
  const { stages } = category;
  const { achieved } = getCategoryProgress(category);
  return (
    <View style={styles.marks}>
      {stages.length > MAX_SLOTS ? (
        <PixelNumber value={`${achieved}/${stages.length}`} color={CABINET.gold} dot={1.5} />
      ) : (
        stages.map((stage) => (
          <View key={stage.goal} style={[styles.mark, stage.isAchieved && styles.markLit]} />
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: GREY[50] },
  header: { minHeight: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 },
  headerSide: { width: 84, minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  headerCount: { alignItems: 'flex-end' },
  heading: { flex: 1, fontSize: 17, fontWeight: '700', color: GREY[900], textAlign: 'center' },
  count: { fontSize: 15, fontWeight: '700', color: PRIMARY[950] },
  cabinet: { flex: 1, backgroundColor: CABINET.wall },
  news: { paddingTop: 20, paddingHorizontal: 16 },
  status: { alignItems: 'center', justifyContent: 'center', gap: 12 },
  statusText: { fontSize: 16, color: GREY.WHITE },
  retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 20 },
  retryText: { fontSize: 15, fontWeight: '700', color: CABINET.gold },
  shelf: { flexDirection: 'row', paddingHorizontal: 12, paddingTop: 20 },
  slot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  pressed: { opacity: 0.75 },
  amount: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 4 },
  unit: { fontSize: 13, fontWeight: '700' },
  plank: {
    minHeight: 15,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderTopWidth: 5,
    borderTopColor: CABINET.woodLight,
    backgroundColor: CABINET.wood,
  },
  plankShadow: { height: 5, backgroundColor: CABINET.woodDark },
  marks: { flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 3, paddingVertical: 2 },
  mark: { width: 7, height: 6, backgroundColor: CABINET.slot },
  markLit: { backgroundColor: CABINET.gold },
  runner: { width: RUNNER_SIZE, height: RUNNER_SIZE, marginBottom: -14, overflow: 'hidden' },
  runnerStrip: { width: RUNNER_SIZE * RUNNER_FRAMES, height: RUNNER_SIZE },
});
