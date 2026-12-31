import { useEffect, useLayoutEffect, useState } from 'react';
import {
  AppState,
  type AppStateStatus,
  Modal,
  Platform,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { PRIMARY } from '~/shared/styles';

// Cafe24PROUP outlines from the approved title artwork, centered on their visible bounds.
const digits = [
  {
    label: '3',
    viewBox: '-841 -841 1682 1682',
    path: 'M139 -209L139 -457L-131 -427L-131 -283L-581 -233L-581 -635L-305 -665L-305 -783L223 -841L223 -707L581 -745L581 -125L293 -93L293 43L581 13L581 635L245 671L245 783L-283 841L-283 711L-581 745L-581 365L-131 315L-131 449L131 419L131 175L-273 221L-273 -163Z',
  },
  {
    label: '2',
    viewBox: '-841 -841 1682 1682',
    path: 'M118 -149L118 -457L-152 -427L-152 -263L-602 -213L-602 -635L-326 -665L-326 -783L202 -841L202 -707L560 -745L560 -73L272 -41L272 217L-152 265L-152 427L602 343L602 707L-602 841L-602 173L-294 141L-294 -103Z',
  },
  {
    label: '1',
    viewBox: '-844 -844 1688 1688',
    path: 'M312 794L-138 844L-138 -364L-312 -344L-312 -744L312 -844Z',
  },
];

export function RunningCountdown({
  startedAt,
  onCancel,
}: {
  startedAt: number;
  onCancel: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const size = Math.min(width * 0.95, height / 1.12);
  // Android copies the host bar visibility on dialog creation. Let the host commit
  // the hidden state first, including on return from the location settings dialog.
  const [showModal, setShowModal] = useState(Platform.OS !== 'android');
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setShowModal(true));
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  const [now, setNow] = useState<number | null>(() =>
    AppState.currentState === 'active' ? Date.now() : null,
  );
  const step = now === null ? -1 : Math.max(0, Math.floor((now - startedAt) / 1000));
  const digit = digits[step];

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function refresh(status: AppStateStatus) {
      clearTimeout(timer);
      if (status !== 'active') {
        setNow(null);
        return;
      }
      const current = Date.now();
      setNow(current);
      const elapsed = Math.max(0, current - startedAt);
      if (elapsed < 3000) {
        timer = setTimeout(() => refresh(AppState.currentState), 1000 - (elapsed % 1000));
      }
    }
    const subscription = AppState.addEventListener('change', refresh);
    refresh(AppState.currentState);
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [startedAt]);

  const phase = useSharedValue(1000);
  useLayoutEffect(() => {
    if (!digit) return;
    const offset = Math.min(1000, Math.max(0, Date.now() - startedAt - step * 1000));
    phase.set(offset);
    phase.set(withTiming(1000, { duration: 1000 - offset, easing: Easing.linear }));
    return () => cancelAnimation(phase);
  }, [digit, phase, startedAt, step]);

  const zoom = useAnimatedStyle(() => {
    const ms = phase.get();
    // Reanimated jumps to the end value when the OS requests reduced motion.
    const enter = Math.max(0, 1 - ms / 230) ** 3;
    const exit = Math.max(0, (ms - 860) / 140) ** 2;
    const scale = ms >= 1000 ? 1 : 1 + 0.12 * enter - 0.1 * exit;
    return { transform: [{ scale }] };
  });

  if (!digit) return null;
  return (
    <>
      <StatusBar hidden />
      <Modal
        visible={showModal}
        animationType="none"
        backdropColor={styles.screen.backgroundColor}
        presentationStyle="fullScreen"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={onCancel}
      >
        <View
          style={styles.screen}
          accessible
          accessibilityViewIsModal
          accessibilityRole="timer"
          accessibilityLabel={digit.label}
          accessibilityLiveRegion="assertive"
          onAccessibilityEscape={onCancel}
        >
          <Animated.View
            style={zoom}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Svg width={size} height={size} viewBox={digit.viewBox}>
              <Defs>
                <LinearGradient id="countdown" x1="0%" y1="100%" x2="93%" y2="0%">
                  <Stop offset="0%" stopColor={PRIMARY[500]} />
                  <Stop offset="53%" stopColor="#77FFAD" />
                  <Stop offset="100%" stopColor="#C4FF84" />
                </LinearGradient>
              </Defs>
              <Path d={digit.path} fill="url(#countdown)" />
            </Svg>
          </Animated.View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#030404', alignItems: 'center', justifyContent: 'center' },
});
