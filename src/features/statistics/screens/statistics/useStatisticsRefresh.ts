import { useFocusEffect } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import {
  getSessionSnapshot,
  isSessionCurrent,
  useAuthStore,
  type SessionSnapshot,
} from '~/features/auth/stores/authStore';
import {
  healthImportService,
  HealthImportPartialSyncError,
} from '~/features/healthImport/services/healthImportService';
import { showHealthImportRejections } from '~/features/healthImport/services/showHealthImportRejections';
import { getRunningRejectionCode } from '~/features/running/services/runningRejection';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { useUserStore } from '~/stores/user/userStore';
import { SessionSupersededError } from '~/utils/storage/errors';

export function useStatisticsRefresh(
  refreshStatistics: (beforeSync: ReadonlyMap<string, number>) => Promise<void>,
) {
  const queryClient = useQueryClient();
  const captureLifetime = useScreenLifetime();
  const generation = useAuthStore((state) => state.sessionGeneration);
  const userId = useUserStore((state) => state.currentUser?.id ?? null);
  const [manualRequest, setManualRequest] = useState<SessionSnapshot | null>(null);
  const isManualRefreshing =
    manualRequest?.generation === generation && manualRequest.userId === userId;

  const refreshWithHealthImport = useCallback(
    async (session = getSessionSnapshot()) => {
      const isScreenCurrent = captureLifetime();
      const isCurrent = () => isScreenCurrent() && isSessionCurrent(session);
      if (!isCurrent()) return;

      const beforeSync = new Map(
        queryClient
          .getQueryCache()
          .findAll({ type: 'active' })
          .map((query) => [query.queryHash, query.state.dataUpdateCount]),
      );
      try {
        const result = await healthImportService.sync(session);
        if (!isCurrent()) return;
        showHealthImportRejections(result);
      } catch (error) {
        const partialResult = error instanceof HealthImportPartialSyncError ? error : null;
        const syncError = partialResult ? partialResult.originalError : error;
        if (!isCurrent() || syncError instanceof SessionSupersededError) return;
        if (partialResult) showHealthImportRejections(partialResult);
        console.warn('⚠️ [StatisticsRefresh] Health 기록 동기화 실패', {
          errorCode: getRunningRejectionCode(syncError) ?? 'health_import_failed',
        });
      }

      if (isCurrent()) await refreshStatistics(beforeSync);
    },
    [captureLifetime, queryClient, refreshStatistics],
  );

  const handleManualRefresh = useCallback(async () => {
    const isScreenCurrent = captureLifetime();
    if (!isScreenCurrent()) return;

    const request = getSessionSnapshot();
    setManualRequest(request);
    try {
      await refreshWithHealthImport(request);
    } finally {
      if (isScreenCurrent()) {
        setManualRequest((current) => (current === request ? null : current));
      }
    }
  }, [captureLifetime, refreshWithHealthImport]);

  // Reset the indicator on blur independently of changes to the selected period.
  useFocusEffect(useCallback(() => () => setManualRequest(null), []));

  useFocusEffect(
    useCallback(() => {
      console.log('📊 [StatisticsRefresh] 탭 포커스 - Health 동기화 후 데이터 새로고침');
      void refreshWithHealthImport();
    }, [refreshWithHealthImport]),
  );

  return { isManualRefreshing, handleManualRefresh };
}
