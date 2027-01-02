import type { NativeModule } from 'react-native';
import type { HealthImportBatchItem } from '../healthImport/models/HealthImport';

/** Relay-only times. The phone removes these before sending a completed record. */
export interface WatchRecovery {
  recoveryGaps?: { startMs: number; endMs: number }[];
  interruptedAtMs?: number;
  interruptedFinishMs?: number;
}

export interface CompletedRunningRequest extends WatchRecovery {
  schemaVersion: 1;
  sessionId: string;
  ownerUserId: number;
  source: 'APPLE_WATCH' | 'WEAR_OS';
  startTimestamp: number;
  endTimestamp: number;
  distance: number;
  durationSec: number;
  cadence: number;
  heartRate: number;
  calorie: number;
  gpsPoints: {
    latitude: number;
    longitude: number;
    timestampMs: number;
    speed: number;
    altitude: number;
    accuracy: number | null;
  }[];
  items?: HealthImportBatchItem[];
}
export type WatchSyncOutcome = 'success' | 'blocked-auth' | 'retry';
export interface WatchSyncAttempt {
  signal?: AbortSignal;
  isActive?: () => Promise<boolean>;
}

export interface WatchSyncNativeBridge extends NativeModule {
  /** False permits phone recording. A failed or incomplete lookup returns null. */
  hasWatch?(): Promise<boolean | null>;
  traceRunStart?(sessionId: string, tapMs: number): void;
  isWatchSyncJobActive?(jobRunId: string): Promise<boolean>;
  finishWatchSyncJob?(jobRunId: string, outcome: WatchSyncOutcome): Promise<boolean>;
  sendRunCommand?(command: {
    ownerUserId: string;
    sessionId: string;
    action: 'prepare' | 'start' | 'cancel' | 'pause' | 'resume' | 'stop';
    updatedAtMs: number;
    launch?: boolean;
  }): Promise<boolean>;
  showPhoneRun?(
    snapshot: {
      ownerUserId: string;
      sessionId: string;
      state: 'running' | 'paused' | 'finished' | 'cleared';
      distanceMeters: number;
      elapsedSec: number;
      speed?: number;
      cadence?: number;
      heartRate?: number;
      calories?: number;
      updatedAtMs: number;
    },
    launch: boolean,
  ): Promise<void>;
  setOwnerUserId(userId: string | null): Promise<void>;
  setAvatarSheet?(ownerUserId: string, pngBase64: string): Promise<void>;
  getPendingRecords(): Promise<CompletedRunningRequest[]>;
  acknowledgeRecord(
    sessionId: string,
    source: string,
    ownerUserId: string,
    runningRecordId: string,
  ): Promise<void>;
}
