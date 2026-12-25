import { useIsFocused } from 'expo-router/react-navigation';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { RunningState, useAppStore } from '~/stores/app/appStore';
import { useLeagueCheckStore } from '~/stores/league/leagueCheckStore';
import { useLeagueCheck } from './useLeagueCheck';

/** Focused tabs share one result claim; active runs keep the result pending. */
export const useLeagueResultNavigation = () => {
  const isFocused = useIsFocused();
  const router = useRouter();
  const runningState = useAppStore((state) => state.runningState);
  const pendingResult = useLeagueCheckStore((state) => state.pendingResult);
  const { checkUncheckedLeagueResult } = useLeagueCheck();

  // A season can settle while the app is in the background, and coming back does not refocus the tab.
  useEffect(() => {
    if (!isFocused) return;
    let wasInBackground = false;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') wasInBackground = true;
      if (state !== 'active' || !wasInBackground) return;
      wasInBackground = false;
      if (useAppStore.getState().runningState !== RunningState.Stopped) return;
      useLeagueCheckStore.getState().allowRecheck();
      void checkUncheckedLeagueResult();
    });
    return () => subscription.remove();
  }, [isFocused, checkUncheckedLeagueResult]);

  useEffect(() => {
    if (!isFocused || useAppStore.getState().runningState !== RunningState.Stopped) return;
    // Read and remove together: another mounted tab may have claimed this render's result.
    const result = useLeagueCheckStore.getState().consumePendingResult();
    if (!result) return;
    router.push({
      pathname: '/league/result' as const,
      params: { resultData: JSON.stringify(result) },
    } as any);
  }, [isFocused, pendingResult, router, runningState]);
};
