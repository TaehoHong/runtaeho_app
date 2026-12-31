import type { SessionSnapshot } from '~/features/auth/stores/authStore';
/**
 * Running ViewModel Hooks - Shared Types
 *
 * RunningViewModel에서 분리된 hook들이 공유하는 타입 정의
 */

import type { MutableRefObject } from 'react';
import type { RunningRecord } from '../../models/RunningRecord';
import type { EndRunningRecord } from '../../models/EndRunningRecord';
import type { Location } from '../../models/Location';
import type { RunningRecordItem } from '../../models/RunningRecordItem';
import type { RunningRejectionCode } from '../../services/runningRejection';
import type { LocationTrackingData } from '../../services/LocationService';
import type { GpsPaceSignal } from '../../services/gps/GpsFilter';
import type { PaceAccumulatorState } from '../../services/gps/PaceFusion';
import type { RunningState } from '~/stores/app/appStore';

import type { PaceSnapshot, RunningStats } from '../../models/RunningStats';
import type { StartCountdown } from './useRunningCountdown';

export type StartRunning = (
  isRequested?: () => boolean,
  countdown?: StartCountdown,
) => Promise<RunningRecord>;

/**
 * 실시간 페이스 계산용 GPS 신호
 */
export type PaceSignal = GpsPaceSignal;

// ============================================
// Hook Return Types
// ============================================

/**
 * useRunningSegments hook 반환 타입
 */
export interface UseRunningSegmentsReturn {
  // State
  currentSegmentItems: RunningRecordItem[];
  segmentDistance: number;
  segmentLocations: Location[];

  // Refs (for synchronous access in callbacks)
  segmentItemsRef: MutableRefObject<RunningRecordItem[]>;
  segmentStartTimeRef: MutableRefObject<number | null>;

  // Actions
  createSegment: (distance: number, locations: Location[], startTime: number) => void;
  finalizeCurrentSegment: (endedAt?: number) => void;
  initializeSegmentTracking: (startedAt?: number) => void;
  processDistanceUpdate: (
    distanceDelta: number,
    newLocations: Location[],
    stopping?: boolean,
  ) => boolean; // returns true if segment was created
  resetSegments: () => void;
  setSegmentDistance: React.Dispatch<React.SetStateAction<number>>;
  setSegmentLocations: React.Dispatch<React.SetStateAction<Location[]>>;
}

/**
 * useRunningStats hook 반환 타입
 */
export interface UseRunningStatsReturn {
  // State
  stats: RunningStats;
  elapsedTime: number;

  // Refs
  statsRef: MutableRefObject<RunningStats>;
  paceSnapshotsRef: MutableRefObject<PaceSnapshot[]>;

  // Actions
  updateStats: (
    distanceMeters: number,
    elapsedSeconds: number,
    heartRate?: number,
    cadence?: number,
    paceState?: PaceAccumulatorState,
  ) => void;
  resetInstantPace: () => void;
  resetStats: () => void;
  setElapsedTime: React.Dispatch<React.SetStateAction<number>>;
  setStats: React.Dispatch<React.SetStateAction<RunningStats>>;

  // Formatting utilities
  formatElapsedTime: (seconds: number) => string;
  formatBpm: (bpm: number | undefined) => string;
  formatPace: (minutes: number, seconds: number) => string;
}

/**
 * useGpsTracking hook props
 */
export interface UseGpsTrackingProps {
  runningState: RunningState;
  onDistanceUpdate: (distanceDelta: number, newLocations: Location[], stopping: boolean) => void;
  onAutoPause?: (at?: number) => void;
}

/**
 * useGpsTracking hook 반환 타입
 */
export interface UseGpsTrackingReturn {
  // State
  distance: number;
  locations: Location[];
  trackingData: LocationTrackingData | null;
  useBackgroundMode: boolean;
  latestPaceSignal: PaceSignal | null;

  // Refs (updated before React publishes the tracking snapshot)
  paceStateRef: MutableRefObject<PaceAccumulatorState>;

  // Actions
  prepareGpsTracking: (isRequested?: () => boolean, countdown?: StartCountdown) => Promise<number>;
  startGpsTracking: (recordId: number) => Promise<void>;
  stopGpsTracking: (
    restoredRecordId?: number,
  ) => Promise<{ distance: number; locations: Location[] }>;
  pauseGpsTracking: () => void;
  resumeGpsTracking: () => void;
  resetGpsTracking: () => void;
}

/**
 * useRunningCharacterControl hook props
 */
export interface UseRunningCharacterControlProps {
  isCharacterReady: boolean;
  runningState: RunningState;
  speed: number;
}

/**
 * useRunningCharacterControl hook 반환 타입
 */
export type UseRunningCharacterControlReturn = Record<string, never>;

/**
 * useRunningLifecycle hook props
 */
export interface UseRunningLifecycleProps {
  // Dependencies from other hooks
  statsRef: MutableRefObject<RunningStats>;
  segmentItemsRef: MutableRefObject<RunningRecordItem[]>;
  paceSnapshotsRef: MutableRefObject<PaceSnapshot[]>;

  // GPS actions
  prepareGpsTracking: UseGpsTrackingReturn['prepareGpsTracking'];
  startGpsTracking: (recordId: number) => Promise<void>;
  stopGpsTracking: (
    restoredRecordId?: number,
  ) => Promise<{ distance: number; locations: Location[] }>;
  pauseGpsTracking: () => void;
  resumeGpsTracking: () => void;
  resetGpsTracking: () => void;

  // Stats actions
  resetStats: () => void;
  setStats: React.Dispatch<React.SetStateAction<RunningStats>>; // Pedometer cadence 업데이트용

  // Segment actions
  initializeSegmentTracking: (startedAt?: number) => void;
  finalizeCurrentSegment: (endedAt?: number) => void;
  resetSegments: () => void;

  // Current values (for final record creation)
  distance: number;
  elapsedTime: number;
  stats: RunningStats;
  currentSegmentItems: RunningRecordItem[];
}

/**
 * Pedometer 데이터 타입
 */
export interface PedometerData {
  steps: number;
  cadence: number;
}

export interface RestoredRunningEnd {
  currentRecord: RunningRecord;
  elapsedTime: number;
  distance: number;
  session: SessionSnapshot;
}

/**
 * useRunningLifecycle hook 반환 타입
 */
export interface UseRunningLifecycleReturn {
  // State
  runningState: RunningState;
  currentRecord: RunningRecord | null;
  wasRunTooShort: boolean;
  startTime: number | null;
  pausedDuration: number;
  getActiveElapsedMs: (at?: number) => number;

  // Sensor state (타이머 업데이트에서 사용)
  sensorHeartRate: number | undefined;
  sensorCadence: number | undefined;
  pedometerData: PedometerData | null;

  // Loading states
  isStarting: boolean;
  isEnding: boolean;
  endRejection: RunningRejectionCode | null;

  // Actions
  startRunning: StartRunning;
  pauseRunning: () => void;
  applyAutoPause: (at?: number) => void;
  resumeRunning: () => boolean;
  endRunning: (restored?: RestoredRunningEnd) => Promise<EndRunningRecord | null>;
  updateCurrentRecord: () => Promise<void>;
  resetRunning: () => void;
}

/**
 * useRunningViewModel 최종 반환 타입 (기존 API 호환)
 */
export interface UseRunningViewModelReturn {
  // State
  runningState: RunningState;
  currentRecord: RunningRecord | null;
  wasRunTooShort: boolean;
  elapsedTime: number;
  distance: number;
  locations: Location[];
  stats: RunningStats;
  trackingData: LocationTrackingData | null;
  useBackgroundMode: boolean;
  currentSegmentItems: RunningRecordItem[];

  // Loading states
  isStarting: boolean;
  isEnding: boolean;
  endRejection: RunningRejectionCode | null;

  // Actions
  startRunning: StartRunning;
  pauseRunning: () => void;
  resumeRunning: () => void;
  endRunning: () => Promise<EndRunningRecord | null>;
  updateCurrentRecord: () => Promise<void>;
  resetRunning: () => void;

  // Formatting utilities
  formatElapsedTime: (seconds: number) => string;
  formatBpm: (bpm: number | undefined) => string;
  formatPace: (minutes: number, seconds: number) => string;

  // Computed values
  isRunning: boolean;
  isPaused: boolean;
  isCompleted: boolean;
  gpsAccuracy: number;
  currentSpeed: number;
  averageSpeed: number;
  formattedStats: ReturnType<typeof import('../../models').formatRunningRecord> | null;
}
