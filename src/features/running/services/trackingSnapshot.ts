import type { Location } from '../models/Location';
import type { BackgroundLocationData, BackgroundTrackingState } from './BackgroundTaskService';
import type { LocationTrackingData } from './LocationService';
import type { GpsFilterState, GpsPaceSignal } from './gps/GpsFilter';
import { createInitialPaceAccumulatorState, type PaceAccumulatorState } from './gps/PaceFusion';

export type TrackingSource = 'idle' | 'foreground' | 'background';

export type TrackingPaceSignal = GpsPaceSignal;

export interface TrackingSnapshot {
  distance: number;
  locations: Location[];
  trackingData: LocationTrackingData | null;
  latestPaceSignal: TrackingPaceSignal | null;
  paceState: PaceAccumulatorState;
  source: TrackingSource;
}

export interface BackgroundResumeState {
  snapshot: TrackingSnapshot;
  filterState: GpsFilterState;
}

export const EMPTY_TRACKING_SNAPSHOT: TrackingSnapshot = {
  distance: 0,
  locations: [],
  trackingData: null,
  latestPaceSignal: null,
  paceState: createInitialPaceAccumulatorState(),
  source: 'idle',
};

export function toBackgroundLocation(location: Location): BackgroundLocationData {
  return {
    latitude: location.latitude,
    longitude: location.longitude,
    timestamp: location.timestamp.getTime(),
    speed: location.speed,
    altitude: location.altitude,
    accuracy: location.accuracy ?? 0,
  };
}

const fromBackgroundLocation = (location: BackgroundLocationData): Location => ({
  latitude: location.latitude,
  longitude: location.longitude,
  altitude: location.altitude,
  accuracy: location.accuracy,
  speed: location.speed,
  timestamp: new Date(location.timestamp),
});

const cloneTrackingData = (
  trackingData: LocationTrackingData | null,
): LocationTrackingData | null => {
  if (!trackingData) return null;

  return {
    ...trackingData,
    currentLocation: trackingData.currentLocation ? { ...trackingData.currentLocation } : null,
  };
};

export function copyTrackingSnapshot(
  snapshot: TrackingSnapshot,
  resetPace = false,
): TrackingSnapshot {
  return {
    distance: snapshot.distance,
    locations: [...snapshot.locations],
    trackingData: cloneTrackingData(snapshot.trackingData),
    latestPaceSignal:
      !resetPace && snapshot.latestPaceSignal ? { ...snapshot.latestPaceSignal } : null,
    paceState: createInitialPaceAccumulatorState(resetPace ? undefined : snapshot.paceState),
    source: snapshot.source,
  };
}

export function toBackgroundResumeState(
  state: BackgroundTrackingState,
  averageSpeed: number,
  isTracking: boolean,
): BackgroundResumeState {
  const {
    totalDistance,
    locations: storedLocations,
    latestPaceSignal,
    filterState,
    paceState,
  } = state;
  const locations = storedLocations.map(fromBackgroundLocation);
  const currentLocation = locations[locations.length - 1] ?? null;
  const speedMps = latestPaceSignal?.speedMps || currentLocation?.speed || 0;

  return {
    filterState,
    snapshot: {
      distance: totalDistance,
      locations,
      latestPaceSignal: latestPaceSignal ? { ...latestPaceSignal } : null,
      paceState,
      trackingData: {
        currentLocation,
        totalDistance,
        currentSpeed: speedMps * 3.6,
        averageSpeed,
        accuracy: currentLocation?.accuracy ?? 0,
        isTracking,
      },
      source: 'background',
    },
  };
}
