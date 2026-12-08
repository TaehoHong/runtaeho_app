/**
 * useGpsTracking Hook
 *
 * Active 러닝 세션의 tracking SSOT를 담당하는 hook
 *
 * 정책:
 * - active 화면의 live source는 foreground GPS 하나만 사용
 * - background tracking은 앱이 background일 때만 수집 경로로 사용
 * - foreground/background handoff와 snapshot 관리는 coordinator 한 곳에서 수행
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useAppStore, RunningState } from '~/stores/app/appStore';
import type { Location } from '../../models/Location';
import { RunningTrackingCoordinator } from '../../services/RunningTrackingCoordinator';
import type { UseGpsTrackingProps, UseGpsTrackingReturn } from './types';

const SEGMENT_DISTANCE_THRESHOLD = 10.0;

export const useGpsTracking = ({
  segmentStartTimeRef,
  statsRef: _statsRef,
  onSegmentCreate,
  onDistanceUpdate,
  onAutoPause,
}: Omit<UseGpsTrackingProps, 'runningState'>): UseGpsTrackingReturn => {
  const runningState = useAppStore((state) => state.runningState);
  const coordinatorRef = useRef<RunningTrackingCoordinator | null>(null);
  const runningStateRef = useRef(runningState);
  const previousDistanceRef = useRef(0);
  const lastProcessedLocationCountRef = useRef(0);
  const currentSegmentDistanceRef = useRef(0);
  const currentSegmentLocationsRef = useRef<Location[]>([]);
  const isStoppingRef = useRef(false);
  const previousSourceRef = useRef<'idle' | 'foreground' | 'background'>('idle');
  const segmentStartTimeSourceRef = useRef(segmentStartTimeRef);
  const onSegmentCreateRef = useRef(onSegmentCreate);
  const onDistanceUpdateRef = useRef(onDistanceUpdate);
  const onAutoPauseRef = useRef(onAutoPause);

  if (!coordinatorRef.current) {
    coordinatorRef.current = new RunningTrackingCoordinator(AppState.currentState);
  }

  const [snapshot, setSnapshot] = useState(() => coordinatorRef.current!.getSnapshot());
  const paceStateRef = useRef(snapshot.paceState);

  useEffect(() => {
    segmentStartTimeSourceRef.current = segmentStartTimeRef;
    onSegmentCreateRef.current = onSegmentCreate;
    onDistanceUpdateRef.current = onDistanceUpdate;
    onAutoPauseRef.current = onAutoPause;
  }, [onAutoPause, onDistanceUpdate, onSegmentCreate, segmentStartTimeRef]);

  useEffect(() => {
    const coordinator = coordinatorRef.current!;
    return coordinator.subscribe((nextSnapshot) => {
      paceStateRef.current = nextSnapshot.paceState;
      const previousSource = previousSourceRef.current;
      const sourceChanged = previousSource !== nextSnapshot.source;

      const appendSegmentProgress = (distanceDelta: number, newLocations: Location[]) => {
        if (distanceDelta < 0) {
          return;
        }

        if (newLocations.length > 0) {
          currentSegmentLocationsRef.current.push(...newLocations);
        }

        if (distanceDelta === 0 && newLocations.length === 0) {
          return;
        }

        currentSegmentDistanceRef.current += distanceDelta;
        onDistanceUpdateRef.current(distanceDelta, newLocations);

        if (distanceDelta === 0) {
          return;
        }

        const currentSegmentStartTime = segmentStartTimeSourceRef.current.current;
        if (
          !isStoppingRef.current &&
          currentSegmentDistanceRef.current >= SEGMENT_DISTANCE_THRESHOLD &&
          currentSegmentStartTime !== null
        ) {
          onSegmentCreateRef.current(
            currentSegmentDistanceRef.current,
            currentSegmentLocationsRef.current,
            currentSegmentStartTime,
          );
          currentSegmentDistanceRef.current = 0;
          currentSegmentLocationsRef.current = [];
        }
      };

      if (sourceChanged) {
        if (
          runningStateRef.current === RunningState.Running ||
          runningStateRef.current === RunningState.Paused
        ) {
          if (
            previousSource === 'background' ||
            (previousSource === 'idle' && nextSnapshot.source === 'foreground')
          ) {
            const handoffDistanceDelta = nextSnapshot.distance - previousDistanceRef.current;
            const handoffLocations = nextSnapshot.locations.slice(
              lastProcessedLocationCountRef.current,
            );
            appendSegmentProgress(handoffDistanceDelta, handoffLocations);
          }
        } else {
          currentSegmentDistanceRef.current = 0;
          currentSegmentLocationsRef.current = [];
        }

        previousDistanceRef.current = nextSnapshot.distance;
        lastProcessedLocationCountRef.current = nextSnapshot.locations.length;
        previousSourceRef.current = nextSnapshot.source;
      } else if (nextSnapshot.distance < previousDistanceRef.current) {
        previousDistanceRef.current = nextSnapshot.distance;
        lastProcessedLocationCountRef.current = nextSnapshot.locations.length;
        currentSegmentDistanceRef.current = 0;
        currentSegmentLocationsRef.current = [];
      }

      if (
        nextSnapshot.source === 'foreground' &&
        runningStateRef.current === RunningState.Running
      ) {
        const distanceDelta = nextSnapshot.distance - previousDistanceRef.current;
        const newLocations = nextSnapshot.locations.slice(lastProcessedLocationCountRef.current);

        if (newLocations.length > 0) {
          lastProcessedLocationCountRef.current = nextSnapshot.locations.length;
        }

        appendSegmentProgress(distanceDelta, newLocations);
        previousDistanceRef.current = nextSnapshot.distance;
      }

      setSnapshot(nextSnapshot);
    });
  }, []);

  useEffect(() => {
    runningStateRef.current = runningState;
    coordinatorRef.current?.setRunningState(runningState);
  }, [runningState]);

  useEffect(() => {
    const coordinator = coordinatorRef.current!;
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      void coordinator
        .handleAppStateChange(nextAppState)
        .then((result) => {
          if (result?.autoPaused) {
            onAutoPauseRef.current?.();
          }
        })
        .catch((error) => console.error('[useGpsTracking] App state handoff failed:', error));
    });

    return () => {
      subscription.remove();
      coordinator.destroy();
    };
  }, []);

  const startGpsTracking = useCallback(async (recordId: number) => {
    previousDistanceRef.current = 0;
    lastProcessedLocationCountRef.current = 0;
    currentSegmentDistanceRef.current = 0;
    currentSegmentLocationsRef.current = [];
    previousSourceRef.current = 'idle';
    await coordinatorRef.current!.startSession(recordId);
    console.log('[useGpsTracking] Tracking session started');
  }, []);

  const stopGpsTracking = useCallback(async () => {
    // Keep accepting the final source snapshot until the coordinator has drained it.
    // Lifecycle finalizes that progress with the original end-button timestamp.
    isStoppingRef.current = true;
    try {
      const result = await coordinatorRef.current!.stopSession();
      runningStateRef.current = RunningState.Stopped;
      currentSegmentDistanceRef.current = 0;
      currentSegmentLocationsRef.current = [];
      console.log('[useGpsTracking] Tracking session stopped');
      return result;
    } finally {
      isStoppingRef.current = false;
    }
  }, []);

  const pauseGpsTracking = useCallback(() => {
    coordinatorRef.current?.pauseSession();
    console.log('[useGpsTracking] Tracking session paused');
  }, []);

  const resumeGpsTracking = useCallback(() => {
    void coordinatorRef.current
      ?.resumeSession()
      .then((result) => {
        if (result?.autoPaused) {
          onAutoPauseRef.current?.();
        }
      })
      .catch((error) => console.error('[useGpsTracking] Tracking session resume failed:', error));
    console.log('[useGpsTracking] Tracking session resume requested');
  }, []);

  const resetGpsTracking = useCallback(() => {
    runningStateRef.current = RunningState.Stopped;
    coordinatorRef.current?.resetSession();
    previousDistanceRef.current = 0;
    lastProcessedLocationCountRef.current = 0;
    currentSegmentDistanceRef.current = 0;
    currentSegmentLocationsRef.current = [];
    previousSourceRef.current = 'idle';
    console.log('[useGpsTracking] Tracking session reset');
  }, []);

  return {
    distance: snapshot.distance,
    locations: snapshot.locations,
    trackingData: snapshot.trackingData,
    useBackgroundMode: snapshot.source === 'background',
    latestPaceSignal: snapshot.latestPaceSignal,
    paceStateRef,
    startGpsTracking,
    stopGpsTracking,
    pauseGpsTracking,
    resumeGpsTracking,
    resetGpsTracking,
  };
};
