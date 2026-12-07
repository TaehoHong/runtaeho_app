import { RunningStatusFormat } from '~/shared/utils/formatters';
import type { RunningRecord } from './RunningRecord';

interface FinishedRunSummaryInput {
  record: RunningRecord | null;
  liveDistanceMeters: number;
  elapsedSec: number;
  liveHeartRate: number | null;
  nowMs: number;
}

export function buildFinishedRunSummary({
  record,
  liveDistanceMeters,
  elapsedSec,
  liveHeartRate,
  nowMs,
}: FinishedRunSummaryInput) {
  const distanceMeters = Math.max(record?.distance ?? 0, liveDistanceMeters);
  const durationSec = Math.max(record?.durationSec ?? 0, elapsedSec);
  const startTimestampMs = record ? record.startTimestamp * 1000 : nowMs;
  const isRewardExcluded =
    record?.acceptanceStatus === 'DUPLICATE' || record?.acceptanceStatus === 'PERSONAL_ONLY';

  return {
    distanceMeters,
    durationSec,
    heartRate: record?.heartRate ?? liveHeartRate,
    earnedPoints: isRewardExcluded ? 0 : Math.floor(distanceMeters / 100),
    pace: RunningStatusFormat.paceFromMetersAndSeconds(distanceMeters, durationSec),
    startTimestamp: new Date(startTimestampMs).toISOString(),
  };
}
