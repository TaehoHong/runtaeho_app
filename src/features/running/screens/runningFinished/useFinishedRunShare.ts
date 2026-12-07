import { router } from 'expo-router';
import { useRef } from 'react';
import { getSessionSnapshot, isSessionCurrent } from '~/features/auth/stores/authStore';
import type { ShareRunningData } from '~/features/share/models/types';
import { useShareEntryTransitionStore } from '~/features/share/stores/shareEntryTransitionStore';
import { useShareStore } from '~/features/share/stores/shareStore';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import type { Location } from '../../models/Location';
import type { RunningRecordItem } from '../../models/RunningRecordItem';
import { runningService } from '../../services/runningService';
import { normalizeRouteLocations, runningRecordItemsToLocations } from '../../utils/routeLocations';

interface FinishedRunShareOptions {
  recordId: number | undefined;
  locations: Location[];
  currentSegmentItems: RunningRecordItem[];
}

export function useFinishedRunShare({
  recordId,
  locations,
  currentSegmentItems,
}: FinishedRunShareOptions) {
  const captureScreen = useScreenLifetime();
  const shareRequestRef = useRef<(() => boolean) | null>(null);

  async function resolveShareLocations(): Promise<Location[]> {
    const currentLocations = normalizeRouteLocations(locations);
    if (currentLocations.length >= 2) return currentLocations;

    const segmentLocations = normalizeRouteLocations(
      currentSegmentItems.flatMap((segment) => segment.locations ?? []),
    );
    if (segmentLocations.length >= 2) return segmentLocations;

    if (recordId === undefined) return [];

    try {
      const items = await runningService.getRunningRecordItems(recordId);
      return runningRecordItemsToLocations(items);
    } catch (error) {
      console.warn('[useFinishedRunShare] Failed to fetch running record items:', error);
      return [];
    }
  }

  async function shareRun(summary: Omit<ShareRunningData, 'locations'>) {
    if (shareRequestRef.current?.()) return;
    const isFocused = captureScreen();
    const session = getSessionSnapshot();
    const isCurrent = () => isFocused() && isSessionCurrent(session);
    if (!isCurrent()) return;

    shareRequestRef.current = isCurrent;
    const resolvedLocations = await resolveShareLocations();
    if (shareRequestRef.current !== isCurrent || !isCurrent()) return;

    useShareStore.getState().setShareData({ ...summary, locations: resolvedLocations });
    useShareEntryTransitionStore.getState().beginEntryTransition();
    router.push('/share/editor');
  }

  function cancelShare() {
    shareRequestRef.current = null;
  }

  return { shareRun, cancelShare };
}
