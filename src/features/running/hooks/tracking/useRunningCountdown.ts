import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { RunningStartError } from '../../models/RunningStartError';

export type StartCountdown = () => Promise<void>;

export function useRunningCountdown() {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [completed, setCompleted] = useState(false);
  const cancel = useRef<(() => void) | null>(null);
  const cancelCountdown = useCallback(() => {
    cancel.current?.();
    setCompleted(false);
  }, []);
  useEffect(() => cancelCountdown, [cancelCountdown]);

  const startCountdown = useCallback<StartCountdown>(() => {
    setStartedAt(Date.now());
    return new Promise<void>((resolve, reject) => {
      const finish = (cancelled: boolean) => {
        clearTimeout(timer);
        subscription.remove();
        cancel.current = null;
        setCompleted(!cancelled);
        setStartedAt(null);
        if (cancelled) reject(new RunningStartError('cancelled', 'Countdown cancelled'));
        else resolve();
      };
      const timer = setTimeout(() => finish(AppState.currentState === 'background'), 3000);
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'background') finish(true);
      });
      cancel.current = () => finish(true);
    });
  }, []);

  return { startedAt, completed, startCountdown, cancelCountdown };
}
