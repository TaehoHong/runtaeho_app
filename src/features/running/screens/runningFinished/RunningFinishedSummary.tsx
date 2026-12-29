import { MainDistanceCard } from '../../components/MainDistanceCard';
import { PointInfoBar } from './PointInfoBar';
import { DetailedStatisticsCard } from './DetailedStatisticsCard';

interface RunningFinishedSummaryProps {
  distanceMeters: number;
  durationSec: number;
  heartRate: number | null;
  earnedPoints: number;
  isSettlementPending: boolean;
  totalPoints: number;
}

export function RunningFinishedSummary({
  distanceMeters,
  durationSec,
  heartRate,
  earnedPoints,
  isSettlementPending,
  totalPoints,
}: RunningFinishedSummaryProps) {
  return (
    <>
      <PointInfoBar
        earnedPoints={earnedPoints}
        isSettlementPending={isSettlementPending}
        totalPoints={totalPoints}
      />
      <DetailedStatisticsCard
        distanceMeters={distanceMeters}
        durationSec={durationSec}
        heartRate={heartRate}
      />
      <MainDistanceCard distanceMeters={distanceMeters} finished />
    </>
  );
}
