import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { useLeagueCheckStore } from '~/stores/league/leagueCheckStore';
import { useLeagueCheck } from '../../hooks/useLeagueCheck';

export function useLeagueFocusRefresh(refreshCurrentLeague: () => Promise<void>) {
  const { checkUncheckedLeagueResult } = useLeagueCheck();

  useFocusEffect(
    useCallback(() => {
      void refreshCurrentLeague();

      // Recheck after a season settles while the app is in the foreground.
      useLeagueCheckStore.getState().allowRecheck();
      void checkUncheckedLeagueResult();
    }, [refreshCurrentLeague, checkUncheckedLeagueResult]),
  );
}
