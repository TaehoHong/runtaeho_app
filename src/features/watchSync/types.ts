import type { NativeModule } from 'react-native';
import type { HealthImportBatchItem } from '../healthImport/models/HealthImport';

export interface CompletedRunningRequest {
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
  isWatchSyncJobActive?(jobRunId: string): Promise<boolean>;
  finishWatchSyncJob?(jobRunId: string, outcome: WatchSyncOutcome): Promise<boolean>;
  showPhoneRun?(
    snapshot: {
      ownerUserId: string;
      sessionId: string;
      state: 'running' | 'paused' | 'finished' | 'cleared';
      distanceMeters: number;
      elapsedSec: number;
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
