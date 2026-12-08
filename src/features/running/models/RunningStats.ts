/**
 * 페이스 데이터 타입
 */
export interface PaceData {
  minutes: number;
  seconds: number;
  totalSeconds: number;
}

/**
 * 실시간 러닝 통계
 * Swift StatsManager에서 마이그레이션
 * 센서 데이터는 undefined 가능 (웨어러블/핸드폰 센서 없을 경우)
 */
export interface RunningStats {
  bpm: number | undefined; // Heart rate (beats per minute) - 센서 데이터 없으면 undefined
  cadence: number | undefined; // 케이던스 (steps/min) - 센서 데이터 없으면 undefined
  pace: PaceData; // 전체 평균 페이스 (러닝 시작~현재)
  instantPace: PaceData; // 순간 페이스 (센서 속도 우선, 최근 3~5초 거리 보조)
  speed: number; // km/h
  calories: number | undefined; // 칼로리 - 센서 데이터 없으면 undefined
}

/**
 * 순간 페이스 계산을 위한 스냅샷 데이터
 */
export interface PaceSnapshot {
  timestamp: number; // 밀리초
  distance: number; // 미터
}

/**
 * 기본 RunningStats 초기값
 */
export const DEFAULT_RUNNING_STATS: RunningStats = {
  bpm: undefined,
  cadence: undefined,
  pace: { minutes: 0, seconds: 0, totalSeconds: 0 },
  instantPace: { minutes: 0, seconds: 0, totalSeconds: 0 },
  speed: 0,
  calories: undefined,
};

/**
 * 기본 PaceData 초기값
 */
export const DEFAULT_PACE_DATA: PaceData = {
  minutes: 0,
  seconds: 0,
  totalSeconds: 0,
};
