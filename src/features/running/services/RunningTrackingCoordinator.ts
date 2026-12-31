import type { AppStateStatus } from 'react-native';
import { RunningState } from '~/stores/app/appStore';
import type { Location } from '../models/Location';
import { RunningStartError } from '../models/RunningStartError';
import { backgroundTaskService } from './BackgroundTaskService';
import { locationService } from './LocationService';
import type { GpsFilterState } from './gps/GpsFilter';
import { createInitialPaceAccumulatorState } from './gps/PaceFusion';
import {
  EMPTY_TRACKING_SNAPSHOT,
  copyTrackingSnapshot,
  toBackgroundLocation,
  toBackgroundResumeState,
  type BackgroundResumeState,
  type TrackingSnapshot,
  type TrackingSource,
} from './trackingSnapshot';

export type { TrackingPaceSignal, TrackingSnapshot, TrackingSource } from './trackingSnapshot';

export interface AppStateTransitionResult {
  autoPaused: boolean;
  reason: 'background_tracking_unavailable' | 'foreground_tracking_unavailable';
}

type SnapshotListener = (snapshot: TrackingSnapshot) => void;

const BACKGROUND_TASK_UNAVAILABLE_MESSAGE =
  'Background tracking task is not registered while app is not active';

export class RunningTrackingCoordinator {
  private snapshot: TrackingSnapshot = EMPTY_TRACKING_SNAPSHOT;
  private listeners = new Set<SnapshotListener>();
  private currentRecordId: number | null = null;
  private runningState: RunningState = RunningState.Stopped;
  private appState: AppStateStatus = 'active';
  private source: TrackingSource = 'idle';
  private transitionInFlight = false;
  private preparing = false;
  private cancelPreparation: (() => void) | undefined;
  private static operations: Promise<unknown> = Promise.resolve();
  private generation = 0;
  private executingGeneration = 0;
  private paceResetPending = false;
  private resumedAt: number | undefined;

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = RunningTrackingCoordinator.operations.then(operation);
    RunningTrackingCoordinator.operations = result.catch(() => undefined);
    return result;
  }

  private assertCurrentOperation(): void {
    if (this.executingGeneration !== this.generation) {
      throw new Error('Tracking session superseded');
    }
  }

  private foregroundDistanceBase = 0;
  private foregroundLocationsBase: Location[] = [];
  private foregroundLiveLocations: Location[] = [];

  private readonly unsubscribeForegroundLocation: () => void;
  private readonly unsubscribeForegroundTracking: () => void;
  private readonly unsubscribeForegroundPaceSignal: () => void;

  constructor(initialAppState: AppStateStatus) {
    this.appState = initialAppState;

    this.unsubscribeForegroundLocation = locationService.subscribeToLocation((location) => {
      if (this.source !== 'foreground') return;

      this.foregroundLiveLocations.push(location);
      this.setSnapshot({
        locations: this.getForegroundCombinedLocations(),
        trackingData: this.snapshot.trackingData
          ? {
              ...this.snapshot.trackingData,
              currentLocation: location,
              accuracy: location.accuracy ?? 0,
            }
          : this.snapshot.trackingData,
      });
    });

    this.unsubscribeForegroundTracking = locationService.subscribeToTrackingData((trackingData) => {
      if (this.source !== 'foreground') return;

      const totalDistance = this.foregroundDistanceBase + trackingData.totalDistance;
      const combinedLocations = this.snapshot.locations;
      const currentLocation =
        combinedLocations[combinedLocations.length - 1] ?? trackingData.currentLocation;

      this.setSnapshot({
        distance: totalDistance,
        locations: combinedLocations,
        trackingData: {
          ...trackingData,
          totalDistance,
          currentLocation,
          accuracy: currentLocation?.accuracy ?? trackingData.accuracy,
        },
      });
    });

    this.unsubscribeForegroundPaceSignal = locationService.subscribeToPaceSignal((paceSignal) => {
      if (this.source !== 'foreground' || this.paceResetPending) return;

      this.setSnapshot({
        latestPaceSignal: {
          ...paceSignal,
          ...(paceSignal.distanceMeters !== undefined && {
            distanceMeters: this.foregroundDistanceBase + paceSignal.distanceMeters,
          }),
        },
        paceState: locationService.getPaceState(),
      });
    });
  }

  destroy(): Promise<void> {
    const cleanup = this.resetSession();
    this.unsubscribeForegroundLocation();
    this.unsubscribeForegroundTracking();
    this.unsubscribeForegroundPaceSignal();
    this.listeners.clear();
    return cleanup;
  }

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());

    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): TrackingSnapshot {
    return copyTrackingSnapshot(this.snapshot);
  }

  setRunningState(runningState: RunningState): void {
    this.runningState = runningState;
  }

  async prepareSession(
    isRequested?: () => boolean,
    countdown?: () => Promise<void>,
  ): Promise<number> {
    const generation = ++this.generation;
    // Wait for the previous session's cleanup without blocking reset on a missing fix.
    await RunningTrackingCoordinator.operations;
    if (generation !== this.generation || isRequested?.() === false) {
      throw new RunningStartError('cancelled', 'Running start cancelled');
    }
    this.preparing = true;
    let requestedAt = Date.now();
    let unsubscribe: (() => void) | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    try {
      return await new Promise<number>((resolve, reject) => {
        const cancel = () => reject(new RunningStartError('cancelled', 'Running start cancelled'));
        this.cancelPreparation = cancel;
        const cancelled = () => isRequested?.() === false || Date.now() - requestedAt >= 60_000;
        timer = setInterval(() => {
          if (cancelled()) cancel();
        }, 500);
        const ready = (location: Location) => {
          if (cancelled() || this.appState !== 'active') return cancel();
          resolve(location.timestamp.getTime());
        };
        const prepare = async () => {
          // Android may present its accuracy settings during registration. Warm up the
          // receiver without seeding the route, then show all three seconds in the app.
          await locationService.startTracking({ resumedAt: requestedAt, startPaused: !!countdown });
          if (this.cancelPreparation !== cancel || cancelled()) return cancel();
          if (countdown) {
            await countdown();
            if (this.cancelPreparation !== cancel || cancelled() || this.appState !== 'active')
              return cancel();
            requestedAt = Date.now();
            locationService.resumeTracking(requestedAt);
          }
          const first = locationService.allLocations[0];
          if (first) ready(first);
          else unsubscribe = locationService.subscribeToLocation(ready);
        };
        void prepare().catch(reject);
      });
    } finally {
      clearInterval(timer);
      unsubscribe?.();
      this.cancelPreparation = undefined;
    }
  }

  startSession(recordId: number): Promise<void> {
    this.paceResetPending = true;
    this.setSnapshot({ latestPaceSignal: null, paceState: createInitialPaceAccumulatorState() });
    const generation = ++this.generation;
    this.transitionInFlight = true;
    return this.enqueue(async () => {
      if (generation !== this.generation) throw new Error('Tracking session superseded');
      this.executingGeneration = generation;
      await this.startSessionInternal(recordId);
      if (generation !== this.generation) throw new Error('Tracking session superseded');
    });
  }

  private async startSessionInternal(recordId: number): Promise<void> {
    this.preparing = false;
    this.currentRecordId = recordId;
    this.runningState = RunningState.Running;
    this.source = 'idle';
    this.paceResetPending = false;
    this.resumedAt = undefined;
    this.foregroundDistanceBase = 0;
    this.foregroundLocationsBase = [];
    this.foregroundLiveLocations = [];
    this.setSnapshot(EMPTY_TRACKING_SNAPSHOT);
    this.transitionInFlight = true;
    let shouldCleanupBackgroundTask = false;
    try {
      if (this.appState !== 'active') {
        throw new RunningStartError('cancelled', 'Running screen is no longer active');
      }
      this.adoptForegroundSource();
      shouldCleanupBackgroundTask = true;
      await backgroundTaskService.startBackgroundTracking(
        recordId,
        {},
        {
          shouldProcessLocations: false,
        },
      );
      this.assertCurrentOperation();
      if (this.appState !== 'active') {
        await this.startBackgroundSource({ requireRegisteredTask: true });
      }
    } catch (error) {
      locationService.stopTracking();
      try {
        if (shouldCleanupBackgroundTask) await this.cleanupBackground();
      } catch (cleanupError) {
        console.error('[RunningTrackingCoordinator] Failed to clean up startup:', cleanupError);
      } finally {
        this.resetFailedStartState();
      }
      throw error;
    } finally {
      this.transitionInFlight = false;
    }
  }

  stopSession(restoredRecordId?: number): Promise<{ distance: number; locations: Location[] }> {
    const generation = ++this.generation;
    return this.enqueue(async () => {
      this.executingGeneration = generation;
      return this.stopSessionInternal(restoredRecordId);
    });
  }

  private async stopSessionInternal(
    restoredRecordId?: number,
  ): Promise<{ distance: number; locations: Location[] }> {
    this.assertCurrentOperation();
    if (
      restoredRecordId !== undefined &&
      this.currentRecordId !== null &&
      this.currentRecordId !== restoredRecordId
    ) {
      throw new Error('Tracking session superseded');
    }
    // Validate and freeze the matching route before stopping a shared native task.
    if (
      this.source === 'background' ||
      (restoredRecordId !== undefined && this.currentRecordId === null)
    ) {
      const backgroundState = await this.takeBackgroundState(restoredRecordId);
      this.assertCurrentOperation();
      this.setSnapshot(backgroundState.snapshot, false);
    }
    locationService.stopTracking();
    const hasRegisteredBackgroundTask = await backgroundTaskService.isTaskRegistered();
    this.assertCurrentOperation();
    if (hasRegisteredBackgroundTask) {
      await backgroundTaskService.stopBackgroundTracking();
      this.assertCurrentOperation();
    }

    // Retain the source on failure so a retry can drain the same pending data.
    this.currentRecordId = null;
    this.source = 'idle';
    this.runningState = RunningState.Stopped;
    this.setSnapshot({
      source: 'idle',
      latestPaceSignal: null,
      paceState: createInitialPaceAccumulatorState(),
      trackingData: this.snapshot.trackingData
        ? { ...this.snapshot.trackingData, isTracking: false }
        : this.snapshot.trackingData,
    });
    return {
      distance: this.snapshot.distance,
      locations: [...this.snapshot.locations],
    };
  }

  pauseSession(): void {
    this.runningState = RunningState.Paused;
    this.paceResetPending = true;
    this.setSnapshot({ latestPaceSignal: null, paceState: createInitialPaceAccumulatorState() });
    const generation = this.generation;
    void this.enqueue(async () => {
      if (generation !== this.generation) return;
      if (this.source === 'foreground') locationService.pauseTracking();
      else if (this.source === 'background')
        await backgroundTaskService.deactivateBackgroundSession();
    }).catch((error) => console.error('[RunningTrackingCoordinator] Failed to pause:', error));
  }

  resumeSession(): Promise<AppStateTransitionResult | null> {
    const resumedAt = Date.now();
    this.resumedAt = resumedAt;
    this.runningState = RunningState.Running;
    this.paceResetPending = true;
    this.setSnapshot({ latestPaceSignal: null, paceState: createInitialPaceAccumulatorState() });
    const generation = this.generation;
    return this.enqueue(async () => {
      if (generation !== this.generation || this.currentRecordId === null) return null;
      this.executingGeneration = generation;
      const resumesForeground =
        this.source === 'foreground' || (this.source === 'idle' && this.appState === 'active');
      try {
        if (this.source === 'foreground') locationService.resumeTracking(resumedAt);
        else if (this.source === 'background')
          await backgroundTaskService.activateBackgroundSession();
        else if (this.appState === 'active') await this.startForegroundSource();
        else await this.startBackgroundSource();
      } catch (error) {
        this.assertCurrentOperation();
        if (resumesForeground) {
          return this.autoPauseAfterTrackingFailure(error, 'foreground_tracking_unavailable');
        }
        if (this.source !== 'background') {
          return this.autoPauseAfterTrackingFailure(error, 'background_tracking_unavailable');
        }
        // The background route has not been drained. Keep it for retry or stop.
        this.runningState = RunningState.Paused;
        return { autoPaused: true, reason: 'background_tracking_unavailable' } as const;
      }
      if (generation !== this.generation || this.runningState !== RunningState.Running) return null;
      this.paceResetPending = false;
      this.setSnapshot({
        paceState:
          this.source === 'foreground'
            ? locationService.getPaceState()
            : createInitialPaceAccumulatorState(),
      });
      return null;
    }).catch((error) => {
      if (generation !== this.generation) return null;
      throw error;
    });
  }

  resetSession(): Promise<void> {
    this.cancelPreparation?.();
    this.paceResetPending = true;
    this.setSnapshot({ latestPaceSignal: null, paceState: createInitialPaceAccumulatorState() });
    const generation = ++this.generation;
    this.runningState = RunningState.Stopped;
    return this.enqueue(async () => {
      this.executingGeneration = generation;
      try {
        if (this.preparing || this.currentRecordId !== null) locationService.stopTracking();
        this.preparing = false;
        if (this.currentRecordId !== null) {
          await this.cleanupBackground();
        }
      } finally {
        this.resetFailedStartState();
      }
    }).catch((error) => {
      console.error('[RunningTrackingCoordinator] Failed to reset tracking:', error);
    });
  }

  private async cleanupBackground(): Promise<void> {
    try {
      await backgroundTaskService.stopBackgroundTracking();
    } finally {
      await backgroundTaskService.clearBackgroundData();
    }
  }

  async handleAppStateChange(
    nextAppState: AppStateStatus,
  ): Promise<AppStateTransitionResult | null> {
    // Inactive (for example Control Center) is not a request to hand off tracking.
    if (nextAppState !== 'active' && nextAppState !== 'background') return null;
    if (this.appState === nextAppState) return null;
    this.appState = nextAppState;
    const generation = this.generation;
    const wasStarting = this.transitionInFlight;
    const transition = this.enqueue(async () => {
      if (generation !== this.generation || this.currentRecordId === null) return null;
      this.executingGeneration = generation;
      let result: AppStateTransitionResult | null = null;
      let target: AppStateStatus;
      do {
        target = this.appState;
        if (target === 'background') result = (await this.handleBackgroundEntry()) ?? result;
        else if (target === 'active') result = (await this.handleActiveEntry()) ?? result;
      } while (generation === this.generation && target !== this.appState);
      return generation === this.generation ? result : null;
    });
    if (wasStarting) {
      void transition.catch((error) => {
        console.error('[RunningTrackingCoordinator] Failed to handle app state change:', error);
      });
      return null;
    }
    return transition.catch((error) => {
      if (generation !== this.generation) return null;
      throw error;
    });
  }

  private async handleBackgroundEntry(): Promise<AppStateTransitionResult | null> {
    if (this.runningState === RunningState.Running) {
      try {
        await this.startBackgroundSource();
        return null;
      } catch (error) {
        this.assertCurrentOperation();
        return this.autoPauseAfterTrackingFailure(error, 'background_tracking_unavailable');
      }
    }

    if (this.runningState === RunningState.Paused && this.source === 'foreground') {
      locationService.stopTracking();
      this.source = 'idle';
      this.setSnapshot({
        source: 'idle',
        trackingData: this.snapshot.trackingData
          ? {
              ...this.snapshot.trackingData,
              isTracking: false,
            }
          : this.snapshot.trackingData,
      });
    }

    return null;
  }

  private async handleActiveEntry(): Promise<AppStateTransitionResult | null> {
    if (this.source !== 'background') {
      return null;
    }

    const backgroundState = await this.takeBackgroundState();
    this.assertCurrentOperation();
    this.setSnapshot(backgroundState.snapshot, false);

    if (this.runningState === RunningState.Running) {
      try {
        await this.startForegroundSource(backgroundState.filterState);
        return null;
      } catch (error) {
        this.assertCurrentOperation();
        return this.autoPauseAfterTrackingFailure(error, 'foreground_tracking_unavailable');
      }
    }

    this.source = 'idle';
    this.setSnapshot({
      source: 'idle',
      trackingData: this.snapshot.trackingData
        ? {
            ...this.snapshot.trackingData,
            isTracking: false,
          }
        : this.snapshot.trackingData,
    });
    return null;
  }

  private async startForegroundSource(filterState?: GpsFilterState): Promise<void> {
    if (this.source === 'foreground') {
      return;
    }

    this.foregroundDistanceBase = this.snapshot.distance;
    this.foregroundLocationsBase = [...this.snapshot.locations];
    this.foregroundLiveLocations = [];

    this.assertCurrentOperation();
    try {
      await locationService.startTracking({
        ...(filterState !== undefined && { filterState }),
        paceState: this.snapshot.paceState,
        distanceOffsetMeters: this.foregroundDistanceBase,
        ...(this.resumedAt !== undefined && { resumedAt: this.resumedAt }),
      });
      this.assertCurrentOperation();
    } catch (error) {
      locationService.stopTracking();
      throw error;
    }
    this.adoptForegroundSource();
  }

  private adoptForegroundSource(): void {
    this.source = 'foreground';
    // The native watcher can deliver samples before its registration promise resolves.
    this.foregroundLiveLocations = locationService.allLocations;
    const trackingData = locationService.getCurrentTrackingData();
    const totalDistance = this.foregroundDistanceBase + trackingData.totalDistance;
    const locations = this.getForegroundCombinedLocations();
    const currentLocation = locations[locations.length - 1] ?? trackingData.currentLocation;
    const latestPaceSignal = locationService.getLatestPaceSignal();
    this.setSnapshot({
      source: 'foreground',
      distance: totalDistance,
      locations,
      trackingData: {
        ...trackingData,
        totalDistance,
        currentLocation,
        accuracy: currentLocation?.accuracy ?? trackingData.accuracy,
      },
      paceState: locationService.getPaceState(),
      latestPaceSignal: latestPaceSignal
        ? {
            ...latestPaceSignal,
            ...(latestPaceSignal.distanceMeters !== undefined && {
              distanceMeters: this.foregroundDistanceBase + latestPaceSignal.distanceMeters,
            }),
          }
        : this.snapshot.latestPaceSignal,
    });
  }

  private async startBackgroundSource({
    requireRegisteredTask = false,
  }: { requireRegisteredTask?: boolean } = {}): Promise<boolean> {
    if (this.source === 'background' || this.currentRecordId === null) {
      return this.source === 'background';
    }

    const isRegistered = await backgroundTaskService.isTaskRegistered();
    this.assertCurrentOperation();

    if (!isRegistered && (this.appState !== 'active' || requireRegisteredTask)) {
      throw new Error(BACKGROUND_TASK_UNAVAILABLE_MESSAGE);
    }

    const filterState =
      this.source === 'foreground' ? locationService.getGpsFilterState() : undefined;
    const seed = {
      totalDistance: this.snapshot.distance,
      locations: this.snapshot.locations.map(toBackgroundLocation),
      latestPaceSignal: this.snapshot.latestPaceSignal
        ? { ...this.snapshot.latestPaceSignal }
        : null,
      paceState:
        this.source === 'foreground' ? locationService.getPaceState() : this.snapshot.paceState,
      ...(filterState !== undefined && { filterState }),
    };

    if (this.source === 'foreground') {
      locationService.stopTracking();
    }

    if (isRegistered) {
      await backgroundTaskService.persistBackgroundTrackingState(this.currentRecordId, seed, {
        shouldProcessLocations: true,
      });
      this.assertCurrentOperation();
      await backgroundTaskService.activateBackgroundSession({ resetFilterState: false });
    } else {
      await backgroundTaskService.startBackgroundTracking(this.currentRecordId, seed);
    }

    this.assertCurrentOperation();
    this.source = 'background';
    this.setSnapshot({
      source: 'background',
    });

    return true;
  }

  private resetFailedStartState(): void {
    this.currentRecordId = null;
    this.runningState = RunningState.Stopped;
    this.source = 'idle';
    this.paceResetPending = false;
    this.resumedAt = undefined;
    this.foregroundDistanceBase = 0;
    this.foregroundLocationsBase = [];
    this.foregroundLiveLocations = [];
    this.setSnapshot(EMPTY_TRACKING_SNAPSHOT);
  }

  private async autoPauseAfterTrackingFailure(
    error: unknown,
    reason: AppStateTransitionResult['reason'],
  ): Promise<AppStateTransitionResult> {
    console.warn(
      '[RunningTrackingCoordinator] Auto-pausing session because tracking is unavailable:',
      reason,
      error,
    );

    locationService.stopTracking();
    this.source = 'idle';
    try {
      await this.cleanupBackground();
    } catch (cleanupError) {
      console.error(
        '[RunningTrackingCoordinator] Failed to clean up paused session:',
        cleanupError,
      );
    }

    this.assertCurrentOperation();
    this.runningState = RunningState.Paused;
    this.paceResetPending = true;
    this.setSnapshot({
      source: 'idle',
      trackingData: this.snapshot.trackingData
        ? {
            ...this.snapshot.trackingData,
            isTracking: false,
            currentSpeed: 0,
          }
        : this.snapshot.trackingData,
    });

    return {
      autoPaused: true,
      reason,
    };
  }

  private async takeBackgroundState(restoredRecordId?: number): Promise<BackgroundResumeState> {
    const state = await backgroundTaskService.takeBackgroundTrackingState(
      this.currentRecordId ?? restoredRecordId,
    );
    return toBackgroundResumeState(
      state,
      this.snapshot.trackingData?.averageSpeed ?? 0,
      this.runningState === RunningState.Running,
    );
  }

  private getForegroundCombinedLocations(): Location[] {
    if (this.foregroundLiveLocations.length === 0) {
      return [...this.foregroundLocationsBase];
    }

    return [...this.foregroundLocationsBase, ...this.foregroundLiveLocations];
  }

  private setSnapshot(
    nextSnapshot: Partial<TrackingSnapshot> | TrackingSnapshot,
    emit: boolean = true,
  ): void {
    if (this.executingGeneration !== this.generation) return;
    const merged: TrackingSnapshot = {
      distance:
        'distance' in nextSnapshot && nextSnapshot.distance !== undefined
          ? nextSnapshot.distance
          : this.snapshot.distance,
      locations:
        'locations' in nextSnapshot && nextSnapshot.locations !== undefined
          ? nextSnapshot.locations
          : this.snapshot.locations,
      trackingData:
        'trackingData' in nextSnapshot
          ? (nextSnapshot.trackingData ?? null)
          : this.snapshot.trackingData,
      latestPaceSignal:
        'latestPaceSignal' in nextSnapshot
          ? (nextSnapshot.latestPaceSignal ?? null)
          : this.snapshot.latestPaceSignal,
      paceState: nextSnapshot.paceState ?? this.snapshot.paceState,
      source:
        'source' in nextSnapshot && nextSnapshot.source !== undefined
          ? nextSnapshot.source
          : this.snapshot.source,
    };

    // Only getSnapshot publishes a defensive copy to consumers.
    this.snapshot = this.paceResetPending
      ? { ...merged, latestPaceSignal: null, paceState: createInitialPaceAccumulatorState() }
      : merged;

    if (!emit) {
      return;
    }

    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }
}
