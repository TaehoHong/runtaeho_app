import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { useAppTranslation } from '~/i18n';
import { Text, TextInput } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { GREY, PRIMARY, RED, sheetHandleStyle, sheetStyle, UI } from '~/shared/styles';
import {
  formatGoalKilometers,
  GOAL_DAYS,
  normalizeDistanceInput,
  parseGoalMeters,
  type WeeklyGoal,
  type WeeklyGoalType,
} from '../models/WeeklyGoal';
import { saveWeeklyGoal } from '../queries/weeklyGoalQueries';

const DEFAULT_DAYS = 3;

interface WeeklyGoalSheetProps {
  goal: WeeklyGoal;
  session: SessionSnapshot;
  onClose: () => void;
}

export function WeeklyGoalSheet({ goal, session, onClose }: WeeklyGoalSheetProps) {
  const t = useAppTranslation();
  const { bottom } = useSafeAreaInsets();
  const client = useQueryClient();
  const [type, setType] = useState<WeeklyGoalType>(goal.goalType ?? 'DAYS');
  const [days, setDays] = useState(
    goal.goalType === 'DAYS' && goal.goalValue !== null ? goal.goalValue : DEFAULT_DAYS,
  );
  const [distance, setDistance] = useState(
    goal.goalType === 'DISTANCE' && goal.goalValue !== null
      ? formatGoalKilometers(goal.goalValue)
      : '',
  );
  const [isSaving, setIsSaving] = useState(false);
  const [hasSaveError, setHasSaveError] = useState(false);
  const [avoidKeyboard, setAvoidKeyboard] = useState(Platform.OS !== 'android');
  const isMounted = useRef(false);
  const saveInFlight = useRef(false);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    // Android's keyboardDidHide frame can still exclude system bars in a translucent modal.
    const show = Keyboard.addListener('keyboardDidShow', () => setAvoidKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setAvoidKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const value = type === 'DAYS' ? days : parseGoalMeters(distance);
  const streakNote = goal.restedLastWeek
    ? t('지난주는 쉬었지만 {{weeks}}주 연속 기록을 지켰어요.', { weeks: goal.streakWeeks })
    : goal.hasRestPass
      ? t('이제 한 주를 쉬어도 연속 기록이 이어져요.')
      : t('한 주에 한 번만 달려도 연속 기록이 이어져요.');

  function select(next: WeeklyGoalType) {
    setType(next);
    setHasSaveError(false);
  }

  function close() {
    if (!saveInFlight.current) onClose();
  }

  async function save() {
    if (value === null || saveInFlight.current) return;
    saveInFlight.current = true;
    setIsSaving(true);
    setHasSaveError(false);
    try {
      await saveWeeklyGoal(client, session, type, value);
      if (isMounted.current) onClose();
    } catch {
      if (isMounted.current && isSessionCurrent(session)) setHasSaveError(true);
    } finally {
      saveInFlight.current = false;
      if (isMounted.current) setIsSaving(false);
    }
  }

  return (
    <Modal transparent animationType="slide" statusBarTranslucent onRequestClose={close}>
      <KeyboardAvoidingView style={styles.overlay} behavior="padding" enabled={avoidKeyboard}>
        <Pressable
          style={styles.backdrop}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel={t('닫기')}
        />
        <View
          style={[styles.sheet, { paddingBottom: Math.max(bottom, UI.margin) + UI.space }]}
          accessibilityViewIsModal
          onAccessibilityEscape={close}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}
            bounces={false}
          >
            <View style={sheetHandleStyle} />
            <View style={styles.heading}>
              <Text style={styles.title} accessibilityRole="header">
                {t('이번 주 목표')}
              </Text>
              <View style={styles.tabs} accessibilityRole="tablist">
                {(['DAYS', 'DISTANCE'] as const).map((tab) => (
                  <Pressable
                    key={tab}
                    style={[styles.tab, type === tab && styles.tabSelected]}
                    accessibilityRole="tab"
                    disabled={isSaving}
                    accessibilityState={{ selected: type === tab, disabled: isSaving }}
                    onPress={() => select(tab)}
                  >
                    <Text style={[styles.tabText, type === tab && styles.tabTextSelected]}>
                      {tab === 'DAYS' ? t('횟수') : t('거리')}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {type === 'DAYS' ? (
              <>
                <Text style={styles.dayTarget}>{t('주 {{count}}일', { count: days })}</Text>
                <View style={styles.days} accessibilityRole="radiogroup">
                  {GOAL_DAYS.map((day) => (
                    <Pressable
                      key={day}
                      style={[styles.day, day === days && styles.daySelected]}
                      accessibilityRole="radio"
                      accessibilityLabel={t('주 {{count}}일', { count: day })}
                      disabled={isSaving}
                      accessibilityState={{ checked: day === days, disabled: isSaving }}
                      onPress={() => setDays(day)}
                    >
                      <Text style={styles.dayText}>{day}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : (
              <View style={styles.amount}>
                <TextInput
                  style={[styles.number, styles.input]}
                  value={distance}
                  onChangeText={(text) => {
                    const next = normalizeDistanceInput(text);
                    if (next !== null) setDistance(next);
                  }}
                  placeholder="0"
                  placeholderTextColor={GREY[250]}
                  selectionColor={PRIMARY[950]}
                  cursorColor={PRIMARY[950]}
                  accessibilityLabel={t('목표 거리 (km)')}
                  keyboardType="decimal-pad"
                  maxFontSizeMultiplier={1.2}
                  autoFocus
                  editable={!isSaving}
                />
                <Text style={styles.unit}>km</Text>
              </View>
            )}

            {type === 'DISTANCE' && <Text style={styles.note}>{streakNote}</Text>}
            {hasSaveError && (
              <Text style={styles.error} accessibilityRole="alert">
                {t('목표를 저장하지 못했어요. 다시 시도해 주세요.')}
              </Text>
            )}
            <ActionButton
              label={t('이만큼 달릴래요')}
              disabled={value === null}
              busy={isSaving}
              spinner
              onPress={() => void save()}
            />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: UI.backdrop },
  sheet: { ...sheetStyle, maxHeight: '88%' },
  content: { paddingHorizontal: UI.margin },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: UI.space,
  },
  title: { fontSize: 18, lineHeight: 28, fontWeight: '700', color: GREY[900] },
  tabs: { flexDirection: 'row', backgroundColor: GREY[100], borderRadius: UI.radius, padding: 3 },
  tab: {
    minWidth: 65,
    minHeight: UI.height - 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: UI.radius,
  },
  tabSelected: { backgroundColor: GREY.WHITE },
  tabText: { fontSize: UI.body, fontWeight: '400', color: GREY[700] },
  tabTextSelected: { fontWeight: '600', color: GREY[900] },
  dayTarget: {
    fontSize: 38,
    lineHeight: 52,
    fontWeight: '700',
    color: GREY[900],
    marginTop: UI.gap,
  },
  amount: {
    minHeight: 104,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 6,
    marginTop: 8,
  },
  number: { fontSize: 80, fontWeight: '700', color: GREY[900], letterSpacing: -2 },
  input: { minWidth: 60, padding: 0, textAlign: 'center' },
  unit: { fontSize: 24, fontWeight: '600', color: GREY[700] },
  days: { flexDirection: 'row', gap: UI.space, marginTop: UI.gap, marginBottom: 28 },
  day: {
    flex: 1,
    minHeight: UI.height,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: UI.radius,
    backgroundColor: GREY[100],
  },
  daySelected: { backgroundColor: UI.accent },
  dayText: { fontSize: UI.body, lineHeight: 24, fontWeight: '600', color: GREY[900] },
  note: {
    fontSize: UI.body,
    lineHeight: 20,
    color: GREY[700],
    textAlign: 'center',
    marginTop: UI.space,
    marginBottom: 20,
  },
  error: { fontSize: UI.body, color: RED.DEFAULT, textAlign: 'center', marginBottom: 12 },
});
