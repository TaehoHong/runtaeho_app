import { t, useAppLanguage } from '~/i18n';
import { useCallback } from 'react';
import type { RefObject } from 'react';
import type { View } from 'react-native';
import type { ShareResult, ShareRunningData } from '../../../models/types';
import { captureAndShare, type ViewBounds } from '../../../services/shareService';
import { RunningStatusFormat } from '~/shared/utils/formatters';

interface UseShareCaptureActionsOptions {
  runningData: ShareRunningData;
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

      const message = t('오늘 {{value0}} 달렸어요! #RunTaeho #러닝', {
        value0: RunningStatusFormat.distance(runningData.distance),
      });

      return captureAndShare(
        exportStageRef,
        t('RunTaeho 러닝 기록'),
        message,
        exportStageBounds,
        isCurrent,
      );
    },
    [runningData.distance],
  );

  return { shareResult };
};
