import { t, useAppLanguage } from '~/i18n';
import { useCallback } from 'react';
import type { RefObject } from 'react';
import type { View } from 'react-native';
import type { ShareResult, ShareRunningData } from '../../../models/types';
import { captureAndShare, type ViewBounds } from '../../../services/shareService';
import { RunningStatusFormat } from '~/shared/utils/formatters';
import { getSessionSnapshot } from '~/features/auth/stores/authStore';
import { APP_LINK } from '~/shared/constants/app';
import { reportActivityLog } from '~/features/auth/services/activityLog';

interface UseShareCaptureActionsOptions {
  runningData: ShareRunningData;
  distanceVisible: boolean;
}

interface UseShareCaptureActionsValue {
  shareResult: (
    exportStageRef: RefObject<View | null>,
    exportStageBounds?: ViewBounds,
    isCurrent?: () => boolean,
  ) => Promise<ShareResult>;
}

export const useShareCaptureActions = ({
  runningData,
  distanceVisible,
}: UseShareCaptureActionsOptions): UseShareCaptureActionsValue => {
  useAppLanguage();
  const shareResult = useCallback(
    async (
      exportStageRef: RefObject<View | null>,
      exportStageBounds?: ViewBounds,
      isCurrent?: () => boolean,
    ): Promise<ShareResult> => {
      if (!exportStageRef.current) {
        return {
          success: false,
          message: t('캡처 및 공유에 실패했습니다.'),
        };
      }

      let message = t('#RunTaeho #러닝');
      if (distanceVisible) {
        const values = { value0: RunningStatusFormat.distance(runningData.distance) };
        const isToday =
          new Date(runningData.startTimestamp).toDateString() === new Date().toDateString();
        message = isToday
          ? t('오늘 {{value0}} 달렸어요! #RunTaeho #러닝', values)
          : t('{{value0}} 달렸어요! #RunTaeho #러닝', values);
      }

      const session = getSessionSnapshot();
      const result = await captureAndShare(
        exportStageRef,
        t('RunTaeho 러닝 기록'),
        `${message}\n${APP_LINK}`,
        exportStageBounds,
        isCurrent,
      );
      if (result.success && !result.cancelled) reportActivityLog('RUN_SHARE', session);
      return result;
    },
    [distanceVisible, runningData.distance, runningData.startTimestamp],
  );

  return { shareResult };
};
