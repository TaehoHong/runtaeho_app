import { useAppTranslation } from '~/i18n';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GestureResponderEvent } from 'react-native';
import { AppState, Platform, TouchableOpacity, View, StyleSheet } from 'react-native';
import { TextBold } from '~/shared/components/typography';
import { GREY } from '~/shared/styles';
import { runningControlButtonStyle } from './runningControlButtonStyle';

interface StopButtonProps {
  onStop: () => void;
  disabled?: boolean;
  cancelStart?: boolean;
}

const HOLD_MS = 3000;
const buttonBounds = { top: 0, left: 0, bottom: 0, right: 0 };

export const StopButton: React.FC<StopButtonProps> = ({
  onStop,
  disabled = false,
  cancelStart = false,
}) => {
  const t = useAppTranslation();
  const [seconds, setSeconds] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStart = useRef<number | undefined>(undefined);
  const cancel = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    touchStart.current = undefined;
    setSeconds(0);
  }, []);

  useFocusEffect(useCallback(() => cancel, [cancel]));
  useEffect(() => {
    if (disabled || cancelStart) return;
    const state = AppState.addEventListener('change', (next) => {
      if (next !== 'active') cancel();
    });
    const blur = Platform.OS === 'android' ? AppState.addEventListener('blur', cancel) : null;
    return () => {
      state.remove();
      blur?.remove();
      cancel();
    };
  }, [cancel, cancelStart, disabled]);

  function beginHold(event: GestureResponderEvent) {
    if (disabled || timer.current !== null) return;
    touchStart.current = event?.nativeEvent?.timestamp;
    const deadline = performance.now() + HOLD_MS;
    function tick() {
      const remaining = deadline - performance.now();
      if (remaining <= 0) {
        cancel();
        onStop();
        return;
      }
      setSeconds(Math.ceil(remaining / 1000));
      timer.current = setTimeout(tick, remaining % 1000 || 1000);
    }
    tick();
  }

  function release(event: GestureResponderEvent) {
    // The native release can reach JS before the last scheduled tick.
    const started = touchStart.current;
    cancel();
    if (started !== undefined && event.nativeEvent.timestamp - started >= HOLD_MS) onStop();
  }

  return (
    <TouchableOpacity
      style={styles.button}
      onPress={cancelStart ? onStop : undefined}
      onPressIn={cancelStart ? undefined : beginHold}
      onPressOut={release}
      pressRetentionOffset={buttonBounds}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={cancelStart ? t('취소') : t('러닝 종료')}
      accessibilityHint={cancelStart ? undefined : t('3초간 길게 누르면 러닝이 종료돼요.')}
      accessibilityState={{ disabled }}
      activeOpacity={0.8}
    >
      {seconds > 0 ? (
        <TextBold style={styles.seconds} numberOfLines={1} adjustsFontSizeToFit>
          {seconds}
        </TextBold>
      ) : (
        <View style={styles.stopIcon} />
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    ...runningControlButtonStyle,
    backgroundColor: '#888888',
  },
  stopIcon: {
    width: 20,
    height: 20,
    backgroundColor: GREY.WHITE,
    borderRadius: 2,
  },
  seconds: { fontSize: 24, color: GREY.WHITE },
});
