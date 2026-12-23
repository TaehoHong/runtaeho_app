import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import { GREY, PRIMARY, RED } from '~/shared/styles';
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
          style={[styles.sheet, { paddingBottom: Math.max(bottom, 20) }]}
          accessibilityViewIsModal
          onAccessibilityEscape={close}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}
            bounces={false}
          >
            <Text style={styles.title} accessibilityRole="header">
              {t('이번 주 목표')}
            </Text>
            <View style={styles.tabs} accessibilityRole="tablist">
              {(['DAYS', 'DISTANCE'] as const).map((tab) => (
                <Pressable
                  key={tab}
                  style={styles.tab}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: type === tab }}
                  onPress={() => select(tab)}
                >
                  <Text style={[styles.tabText, type === tab && styles.tabTextSelected]}>
                    {tab === 'DAYS' ? t('일수') : t('거리')}
                  </Text>
                  <View style={[styles.tabDot, type === tab && styles.tabDotSelected]} />
                </Pressable>
              ))}
            </View>

            {type === 'DAYS' ? (
              <>
                <View style={styles.amount} accessible={false}>
                  <Text style={styles.number}>{days}</Text>
                  <Text style={styles.unit}>{t('일')}</Text>
                </View>
                <View style={styles.dots} accessibilityRole="radiogroup">
                  {GOAL_DAYS.map((day) => (
                    <Pressable
                      key={day}
                      style={styles.day}
                      accessibilityRole="radio"
                      accessibilityLabel={t('주 {{count}}일', { count: day })}
                      accessibilityState={{ checked: day === days }}
                      onPress={() => setDays(day)}
                    >
                      <View style={styles.dotTrack}>
                        {day > 1 && (
                          <View style={[styles.line, styles.lineLeft, day <= days && styles.lit]} />
                        )}
                        {day < GOAL_DAYS.length && (
                          <View style={[styles.line, styles.lineRight, day < days && styles.lit]} />
                        )}
                        <View
                          style={[
                            styles.dot,
                            day <= days && styles.lit,
                            day === days && styles.dotSelected,
                          ]}
                        />
                      </View>
                      <Text style={[styles.dayText, day === days && styles.dayTextSelected]}>
                        {day}
                      </Text>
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
                  selectionColor={PRIMARY[600]}
                  accessibilityLabel={t('목표 거리 (km)')}
                  keyboardType="decimal-pad"
                  maxFontSizeMultiplier={1.2}
                  autoFocus
                  editable={!isSaving}
                />
                <Text style={styles.unit}>km</Text>
              </View>
            )}

            <Text style={styles.note}>{streakNote}</Text>
            {hasSaveError && (
              <Text style={styles.error} accessibilityRole="alert">
                {t('목표를 저장하지 못했어요. 다시 시도해 주세요.')}
              </Text>
            )}
            <Pressable
              style={({ pressed }) => [
                styles.button,
                (pressed || value === null || isSaving) && styles.inactive,
              ]}
              accessibilityRole="button"
              accessibilityState={{ disabled: value === null || isSaving, busy: isSaving }}
              disabled={value === null || isSaving}
              onPress={() => void save()}
            >
              {isSaving ? (
                <ActivityIndicator color={GREY[900]} />
              ) : (
                <Text style={styles.buttonText}>{t('이만큼 달릴래요')}</Text>
              )}
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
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
    backgroundColor: GREY.WHITE,
  },
  content: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 8 },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '700', color: GREY[900], textAlign: 'center' },
  tabs: { flexDirection: 'row', justifyContent: 'center', marginTop: 8 },
  tab: { minWidth: 64, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  tabText: { fontSize: 16, fontWeight: '600', color: GREY[600] },
  tabTextSelected: { color: GREY[900] },
  tabDot: { width: 5, height: 5, borderRadius: 3, marginTop: 4 },
  tabDotSelected: { backgroundColor: PRIMARY[600] },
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
  dots: { flexDirection: 'row', marginTop: 8 },
  day: { flex: 1, minHeight: 56, alignItems: 'center' },
  dotTrack: { width: '100%', height: 28, alignItems: 'center', justifyContent: 'center' },
  line: { position: 'absolute', height: 4, backgroundColor: 'transparent' },
  lineLeft: { left: 0, right: '50%' },
  lineRight: { left: '50%', right: 0 },
  lit: { backgroundColor: PRIMARY[600] },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: GREY[200] },
  dotSelected: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 9,
    borderColor: PRIMARY[600],
    backgroundColor: GREY.WHITE,
  },
  dayText: { fontSize: 14, fontWeight: '500', color: GREY[600], marginTop: 6 },
  dayTextSelected: { fontWeight: '700', color: GREY[900] },
  note: {
    fontSize: 14,
    lineHeight: 20,
    color: GREY[700],
    textAlign: 'center',
    marginTop: 16,
    marginBottom: 20,
  },
  error: { fontSize: 14, color: RED.DEFAULT, textAlign: 'center', marginBottom: 12 },
  button: {
    minHeight: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    backgroundColor: PRIMARY[600],
  },
  buttonText: { fontSize: 17, fontWeight: '700', color: GREY[900] },
  inactive: { opacity: 0.5 },
});
