import { t } from '~/i18n';
/**
 * Background Task Service
 * Expo Task Manager를 사용하여 백그라운드 위치 추적 구현
 * Android: Foreground Service
 * iOS: Background Location Updates
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import {
  createInitialGpsFilterState,
  reduceGpsSample,
  type GpsFilterResult,
  type GpsFilterState,
  type GpsRejectReason,
  type GpsPaceSignal,
  createGpsSample,
  createGpsPaceSignal,
} from './gps/GpsFilter';
import { getGpsCorrectionStrategy } from './gps/GpsCorrectionStrategy';
import {
  consumePaceSignal,
  createInitialPaceAccumulatorState,
  type PaceAccumulatorState,
} from './gps/PaceFusion';
import { RED } from '~/shared/styles';

/**
 * Task 이름 상수
 */
export const BACKGROUND_LOCATION_TASK = 'background-location-task';

/**
 * AsyncStorage 키
 */
const STORAGE_KEYS = {
  RUNNING_SESSION: '@running_session',
  BACKGROUND_LOCATIONS: '@background_locations',
  TOTAL_DISTANCE: '@total_distance',
  LATEST_PACE_SIGNAL: '@latest_pace_signal',
  GPS_FILTER_STATE: '@gps_filter_state',
  PACE_STATE: '@pace_state',
} as const;

/**
 * 백그라운드 세션 데이터
 */
interface BackgroundRunningSession {
  runningRecordId: number;
  // Earliest timestamp belonging to the current background processing interval.
  startTime: number;
  shouldProcessLocations: boolean;
  totalDistance: number;
  locationCount: number;
}

/**
 * 백그라운드 위치 데이터
 */
export interface BackgroundLocationData {
  latitude: number;
  longitude: number;
  timestamp: number;
  speed: number;
  altitude: number;
  accuracy: number;
}

export type BackgroundPaceSignal = GpsPaceSignal;

export interface BackgroundTrackingSeed {
  totalDistance?: number;
  locations?: BackgroundLocationData[];
  latestPaceSignal?: BackgroundPaceSignal | null;
  filterState?: GpsFilterState;
  paceState?: PaceAccumulatorState;
}

export interface BackgroundTrackingState {
  totalDistance: number;
  locations: BackgroundLocationData[];
  latestPaceSignal: BackgroundPaceSignal | null;
  filterState: GpsFilterState;
  paceState: PaceAccumulatorState;
}

export interface BackgroundTrackingOptions {
  shouldProcessLocations?: boolean;
}

const BACKGROUND_SESSION_NOT_INITIALIZED_MESSAGE = 'Background tracking session is not initialized';

// Share one boundary between TaskManager callbacks and foreground handoffs.
// Native task start/stop must stay outside it: they may wait for a callback.
let backgroundStateOperations: Promise<unknown> = Promise.resolve();

const enqueueBackgroundStateOperation = <T>(operation: () => Promise<T>): Promise<T> => {
  const result = backgroundStateOperations.then(operation);
  backgroundStateOperations = result.catch(() => undefined);
  return result;
};

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const parseBackgroundRunningSession = (raw: string): BackgroundRunningSession => {
  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Invalid background tracking session JSON');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid background tracking session shape');
  }

  const session = parsed as {
    runningRecordId?: unknown;
    startTime?: unknown;
    shouldProcessLocations?: unknown;
    isActive?: unknown;
    totalDistance?: unknown;
    locationCount?: unknown;
  };

  const shouldProcessLocations =
    typeof session.shouldProcessLocations === 'boolean'
      ? session.shouldProcessLocations
      : typeof session.isActive === 'boolean'
        ? session.isActive
        : null;

  if (
    !isFiniteNumber(session.runningRecordId) ||
    !isFiniteNumber(session.startTime) ||
    shouldProcessLocations === null ||
    !isFiniteNumber(session.totalDistance) ||
    !isFiniteNumber(session.locationCount)
  ) {
    throw new Error('Invalid background tracking session shape');
  }

  return {
    runningRecordId: session.runningRecordId,
    startTime: session.startTime,
    shouldProcessLocations,
    totalDistance: session.totalDistance,
    locationCount: session.locationCount,
  };
};

const resolveShouldProcessLocations = ({
  shouldProcessLocations,
}: BackgroundTrackingOptions): boolean => shouldProcessLocations ?? true;

interface BackgroundGpsFilterSummary {
  acceptedCount: number;
  acceptedDistanceMeters: number;
  rejected: Partial<Record<GpsRejectReason, number>>;
}

const createBackgroundGpsFilterSummary = (): BackgroundGpsFilterSummary => ({
  acceptedCount: 0,
  acceptedDistanceMeters: 0,
  rejected: {},
});

const recordBackgroundGpsFilterResult = (
  summary: BackgroundGpsFilterSummary,
  result: GpsFilterResult,
): void => {
  if (result.acceptedForDistance) {
    summary.acceptedCount += 1;
    summary.acceptedDistanceMeters += result.distanceMeters;
    return;
  }

  if (result.reason === 'NO_PREVIOUS_SAMPLE') {
    return;
  }

  summary.rejected[result.reason] = (summary.rejected[result.reason] ?? 0) + 1;
};

const logAndroidBackgroundGpsFilterSummary = (summary: BackgroundGpsFilterSummary): void => {
  if (summary.acceptedCount === 0 && Object.keys(summary.rejected).length === 0) {
    return;
  }

  console.log('[BackgroundTask] Android GPS filter summary:', {
    acceptedCount: summary.acceptedCount,
    acceptedDistanceMeters: Number(summary.acceptedDistanceMeters.toFixed(2)),
    rejected: summary.rejected,
  });
};

/**
 * Background Task 정의
 * 백그라운드에서 위치 업데이트 처리
 */
export const processBackgroundLocationTask = async ({
  data,
  error,
}: {
  data?: unknown;
  error?: unknown;
}): Promise<void> =>
  enqueueBackgroundStateOperation(async () => {
    if (error) {
      console.error('[BackgroundTask] Error:', error);
      return;
    }

    if (data) {
      const { locations } = data as { locations: Location.LocationObject[] };

      if (!locations || locations.length === 0) {
        return;
      }

      try {
        // 현재 세션 정보 가져오기
        const sessionData = await AsyncStorage.getItem(STORAGE_KEYS.RUNNING_SESSION);
        if (!sessionData) {
          // console.log('[BackgroundTask] No active session');
          return;
        }

        const session = parseBackgroundRunningSession(sessionData);
        if (!session.shouldProcessLocations) {
          return;
        }

        const filterStateData = await AsyncStorage.getItem(STORAGE_KEYS.GPS_FILTER_STATE);
        let gpsFilterState: GpsFilterState = filterStateData
          ? createInitialGpsFilterState(JSON.parse(filterStateData))
          : createInitialGpsFilterState();
        const paceStateData = await AsyncStorage.getItem(STORAGE_KEYS.PACE_STATE);
        let paceState = createInitialPaceAccumulatorState(
          paceStateData ? JSON.parse(paceStateData) : undefined,
        );

        // 새로운 위치들 처리
        let totalDistanceAdded = 0;
        const newLocations: BackgroundLocationData[] = [];
        let latestPaceSignal: BackgroundPaceSignal | null = null;
        const strategy = getGpsCorrectionStrategy({
          platform: Platform.OS,
          source: 'background',
        });
        const filterConfig = strategy.getFilterConfig();
        const filterSummary = Platform.OS === 'android' ? createBackgroundGpsFilterSummary() : null;

        for (const location of [...locations].sort((a, b) => a.timestamp - b.timestamp)) {
          // A registered native task may deliver a batch from before a new session or resume.
          if (location.timestamp < session.startTime) continue;
          const currentSample = createGpsSample(location);

          const newLocation: BackgroundLocationData = {
            latitude: currentSample.latitude,
            longitude: currentSample.longitude,
            timestamp: location.timestamp,
            speed: location.coords.speed || 0,
            altitude: location.coords.altitude || 0,
            accuracy: location.coords.accuracy || 0,
          };

          const { result: filterResult, nextState } = reduceGpsSample(
            gpsFilterState,
            currentSample,
            filterConfig,
          );
          gpsFilterState = nextState;
          if (filterSummary) {
            recordBackgroundGpsFilterResult(filterSummary, filterResult);
          }

          if (filterResult.acceptedForDistance) {
            totalDistanceAdded += filterResult.distanceMeters;
          }

          if (filterResult.acceptedForPath) {
            newLocations.push(newLocation);
          }

          if (filterResult.acceptedForPace) {
            latestPaceSignal = createGpsPaceSignal(
              currentSample,
              filterResult,
              session.totalDistance + totalDistanceAdded,
            );
            paceState = consumePaceSignal(paceState, latestPaceSignal);
          }
        }

        // 업데이트된 데이터 저장
        const updates: [string, string][] = [];
        let locationCount = session.locationCount;
        if (newLocations.length > 0) {
          const raw =
            (await AsyncStorage.getItem(STORAGE_KEYS.BACKGROUND_LOCATIONS))?.trim() || '[]';
          const route: unknown = JSON.parse(raw);
          if (!Array.isArray(route)) throw new Error('Invalid background route');
          locationCount = route.length + newLocations.length;
          // Validate the stored array, but serialize only the new points.
          const batch = JSON.stringify(newLocations);
          const combined = route.length ? raw.slice(0, -1) + ',' + batch.slice(1) : batch;
          updates.push([STORAGE_KEYS.BACKGROUND_LOCATIONS, combined]);
        }
        const updatedSession: BackgroundRunningSession = {
          ...session,
          totalDistance: session.totalDistance + totalDistanceAdded,
          locationCount,
        };

        updates.push(
          [STORAGE_KEYS.RUNNING_SESSION, JSON.stringify(updatedSession)],
          [STORAGE_KEYS.TOTAL_DISTANCE, updatedSession.totalDistance.toString()],
          [STORAGE_KEYS.GPS_FILTER_STATE, JSON.stringify(gpsFilterState)],
          [STORAGE_KEYS.PACE_STATE, JSON.stringify(paceState)],
        );

        if (latestPaceSignal) {
          updates.push([STORAGE_KEYS.LATEST_PACE_SIGNAL, JSON.stringify(latestPaceSignal)]);
        }

        await AsyncStorage.multiSet(updates);

        if (filterSummary) {
          logAndroidBackgroundGpsFilterSummary(filterSummary);
        }
      } catch (err) {
        console.error('[BackgroundTask] Error processing locations:', err);
      }
    }
  });

TaskManager.defineTask(BACKGROUND_LOCATION_TASK, processBackgroundLocationTask);

/**
 * Background Task Service
 */
export class BackgroundTaskService {
  private static instance: BackgroundTaskService;

  private constructor() {}

  static getInstance(): BackgroundTaskService {
    if (!BackgroundTaskService.instance) {
      BackgroundTaskService.instance = new BackgroundTaskService();
    }
    return BackgroundTaskService.instance;
  }

  private async persistTrackingState(
    runningRecordId: number,
    seed: BackgroundTrackingSeed = {},
    options: BackgroundTrackingOptions = {},
  ): Promise<void> {
    const session: BackgroundRunningSession = {
      runningRecordId,
      startTime: Date.now(),
      shouldProcessLocations: resolveShouldProcessLocations(options),
      totalDistance: seed.totalDistance ?? 0,
      locationCount: seed.locations?.length ?? 0,
    };

    await enqueueBackgroundStateOperation(() =>
      AsyncStorage.multiSet([
        [STORAGE_KEYS.RUNNING_SESSION, JSON.stringify(session)],
        [STORAGE_KEYS.BACKGROUND_LOCATIONS, JSON.stringify(seed.locations ?? [])],
        [STORAGE_KEYS.TOTAL_DISTANCE, String(seed.totalDistance ?? 0)],
        [
          STORAGE_KEYS.GPS_FILTER_STATE,
          JSON.stringify(createInitialGpsFilterState(seed.filterState)),
        ],
        [STORAGE_KEYS.LATEST_PACE_SIGNAL, JSON.stringify(seed.latestPaceSignal ?? null)],
        [
          STORAGE_KEYS.PACE_STATE,
          JSON.stringify(createInitialPaceAccumulatorState(seed.paceState)),
        ],
      ]),
    );
  }

  /**
   * 백그라운드 추적 시작
   */
  async startBackgroundTracking(
    runningRecordId: number,
    seed: BackgroundTrackingSeed = {},
    options: BackgroundTrackingOptions = {},
  ): Promise<void> {
    try {
      // 권한 상태만 확인한다.
      // 권한 요청 UI는 RunningStartPanel/PermissionManager에서만 담당해야 한다.
      const { status: foregroundStatus } = await Location.getForegroundPermissionsAsync();
      if (foregroundStatus !== 'granted') {
        throw new Error('Foreground location permission required');
      }

      // Coordinator가 앱 활성 상태에서 시작한 추적을 화면 잠금 후에도 유지한다.
      // iOS background updates / Android foreground service는 사용 중 위치 권한을 사용한다.
      await this.persistTrackingState(runningRecordId, seed, options);

      // Task가 이미 등록되어 있는지 확인
      const isRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_LOCATION_TASK);
      if (isRegistered) {
        await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
      }

      const strategy = getGpsCorrectionStrategy({
        platform: Platform.OS,
        source: 'background',
      });

      // 백그라운드 위치 업데이트 시작
      await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
        ...strategy.getLocationOptions(),
        // Foreground Service 설정 (Android)
        ...(Platform.OS === 'android' && {
          foregroundService: {
            notificationTitle: t('RunTaeho 러닝 추적 중'),
            notificationBody: t('러닝 기록이 진행 중입니다.'),
            notificationColor: RED[400],
          },
        }),
      });

      console.log('[BackgroundTask] Started background tracking');
    } catch (error) {
      console.error('[BackgroundTask] Failed to start:', error);
      throw error;
    }
  }

  async persistBackgroundTrackingState(
    runningRecordId: number,
    seed: BackgroundTrackingSeed = {},
    options: BackgroundTrackingOptions = {},
  ): Promise<void> {
    try {
      await this.persistTrackingState(runningRecordId, seed, options);
    } catch (error) {
      console.error('[BackgroundTask] Failed to persist tracking state:', error);
      throw error;
    }
  }

  /**
   * 백그라운드 추적 중지
   */
  async stopBackgroundTracking(): Promise<void> {
    try {
      await enqueueBackgroundStateOperation(async () => {
        const sessionData = await AsyncStorage.getItem(STORAGE_KEYS.RUNNING_SESSION);
        if (sessionData) {
          const session = parseBackgroundRunningSession(sessionData);
          await AsyncStorage.setItem(
            STORAGE_KEYS.RUNNING_SESSION,
            JSON.stringify({ ...session, shouldProcessLocations: false }),
          );
        }
      });

      const isRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_LOCATION_TASK);
      if (isRegistered) {
        await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
      }

      console.log('[BackgroundTask] Stopped background tracking');
    } catch (error) {
      console.error('[BackgroundTask] Failed to stop:', error);
      throw error;
    }
  }

  /**
   * 백그라운드 추적 일시정지 (세션 비활성화)
   */
  async deactivateBackgroundSession(): Promise<void> {
    return enqueueBackgroundStateOperation(async () => {
      try {
        const sessionData = await AsyncStorage.getItem(STORAGE_KEYS.RUNNING_SESSION);
        if (!sessionData) return;

        const session = parseBackgroundRunningSession(sessionData);
        await AsyncStorage.multiSet([
          [
            STORAGE_KEYS.RUNNING_SESSION,
            JSON.stringify({ ...session, shouldProcessLocations: false }),
          ],
          [STORAGE_KEYS.GPS_FILTER_STATE, JSON.stringify(createInitialGpsFilterState())],
          [STORAGE_KEYS.LATEST_PACE_SIGNAL, JSON.stringify(null)],
          [STORAGE_KEYS.PACE_STATE, JSON.stringify(createInitialPaceAccumulatorState())],
        ]);
        console.log('[BackgroundTask] Deactivated background session');
      } catch (error) {
        console.error('[BackgroundTask] Failed to deactivate background session:', error);
        throw error;
      }
    });
  }

  /**
   * 백그라운드 추적 재개 (세션 활성화 + 필터 재앵커)
   */
  async activateBackgroundSession({
    resetFilterState = true,
  }: { resetFilterState?: boolean } = {}): Promise<void> {
    const startTime = Date.now();
    return enqueueBackgroundStateOperation(async () => {
      try {
        const sessionData = await AsyncStorage.getItem(STORAGE_KEYS.RUNNING_SESSION);
        if (!sessionData) {
          throw new Error(BACKGROUND_SESSION_NOT_INITIALIZED_MESSAGE);
        }

        const session = parseBackgroundRunningSession(sessionData);
        const updates: [string, string][] = [
          [
            STORAGE_KEYS.RUNNING_SESSION,
            JSON.stringify({
              ...session,
              ...(resetFilterState && { startTime }),
              shouldProcessLocations: true,
            }),
          ],
        ];
        if (resetFilterState) {
          updates.push(
            [STORAGE_KEYS.GPS_FILTER_STATE, JSON.stringify(createInitialGpsFilterState())],
            [STORAGE_KEYS.LATEST_PACE_SIGNAL, JSON.stringify(null)],
            [STORAGE_KEYS.PACE_STATE, JSON.stringify(createInitialPaceAccumulatorState())],
          );
        }
        await AsyncStorage.multiSet(updates);
        console.log('[BackgroundTask] Activated background session');
      } catch (error) {
        console.error('[BackgroundTask] Failed to activate background session:', error);
        throw error;
      }
    });
  }

  /** Drain pending writes, close background processing, and preserve its final filter. */
  async takeBackgroundTrackingState(expectedRecordId?: number): Promise<BackgroundTrackingState> {
    return enqueueBackgroundStateOperation(async () => {
      const entries = await AsyncStorage.multiGet([
        STORAGE_KEYS.RUNNING_SESSION,
        STORAGE_KEYS.TOTAL_DISTANCE,
        STORAGE_KEYS.BACKGROUND_LOCATIONS,
        STORAGE_KEYS.LATEST_PACE_SIGNAL,
        STORAGE_KEYS.GPS_FILTER_STATE,
        STORAGE_KEYS.PACE_STATE,
      ]);
      const values = new Map(entries);
      const sessionData = values.get(STORAGE_KEYS.RUNNING_SESSION);
      const session = sessionData ? parseBackgroundRunningSession(sessionData) : null;
      if (expectedRecordId !== undefined && session?.runningRecordId !== expectedRecordId) {
        throw new Error('Background tracking record does not match the requested session');
      }
      const distanceData = values.get(STORAGE_KEYS.TOTAL_DISTANCE);
      const locationsData = values.get(STORAGE_KEYS.BACKGROUND_LOCATIONS);
      const paceData = values.get(STORAGE_KEYS.LATEST_PACE_SIGNAL);
      const filterData = values.get(STORAGE_KEYS.GPS_FILTER_STATE);
      const paceStateData = values.get(STORAGE_KEYS.PACE_STATE);
      const state: BackgroundTrackingState = {
        totalDistance: distanceData ? parseFloat(distanceData) : 0,
        locations: locationsData ? JSON.parse(locationsData) : [],
        latestPaceSignal: paceData ? JSON.parse(paceData) : null,
        filterState: filterData
          ? createInitialGpsFilterState(JSON.parse(filterData))
          : createInitialGpsFilterState(),
        paceState: createInitialPaceAccumulatorState(
          paceStateData ? JSON.parse(paceStateData) : undefined,
        ),
      };

      if (session) {
        await AsyncStorage.setItem(
          STORAGE_KEYS.RUNNING_SESSION,
          JSON.stringify({ ...session, shouldProcessLocations: false }),
        );
      }

      return state;
    });
  }

  /**
   * 현재 세션 정보 조회
   */
  async getCurrentSession(): Promise<BackgroundRunningSession | null> {
    try {
      const sessionData = await AsyncStorage.getItem(STORAGE_KEYS.RUNNING_SESSION);
      return sessionData ? parseBackgroundRunningSession(sessionData) : null;
    } catch (error) {
      console.error('[BackgroundTask] Failed to get session:', error);
      return null;
    }
  }

  /**
   * 최신 실시간 페이스 신호 조회
   */
  async getLatestPaceSignal(): Promise<BackgroundPaceSignal | null> {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEYS.LATEST_PACE_SIGNAL);
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      console.error('[BackgroundTask] Failed to get latest pace signal:', error);
      throw error;
    }
  }

  async getGpsFilterState(): Promise<GpsFilterState> {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEYS.GPS_FILTER_STATE);
      return raw ? createInitialGpsFilterState(JSON.parse(raw)) : createInitialGpsFilterState();
    } catch (error) {
      console.error('[BackgroundTask] Failed to get GPS filter state:', error);
      throw error;
    }
  }

  /**
   * 수집된 위치 데이터 조회
   */
  async getBackgroundLocations(): Promise<BackgroundLocationData[]> {
    try {
      const locationsData = await AsyncStorage.getItem(STORAGE_KEYS.BACKGROUND_LOCATIONS);
      return locationsData ? JSON.parse(locationsData) : [];
    } catch (error) {
      console.error('[BackgroundTask] Failed to get locations:', error);
      throw error;
    }
  }

  /**
   * 총 거리 조회
   */
  async getTotalDistance(): Promise<number> {
    try {
      const distance = await AsyncStorage.getItem(STORAGE_KEYS.TOTAL_DISTANCE);
      return distance ? parseFloat(distance) : 0;
    } catch (error) {
      console.error('[BackgroundTask] Failed to get distance:', error);
      throw error;
    }
  }

  /**
   * 백그라운드 데이터 초기화
   */
  async clearBackgroundData(): Promise<void> {
    try {
      await enqueueBackgroundStateOperation(() =>
        AsyncStorage.multiRemove([
          STORAGE_KEYS.RUNNING_SESSION,
          STORAGE_KEYS.BACKGROUND_LOCATIONS,
          STORAGE_KEYS.TOTAL_DISTANCE,
          STORAGE_KEYS.LATEST_PACE_SIGNAL,
          STORAGE_KEYS.GPS_FILTER_STATE,
          STORAGE_KEYS.PACE_STATE,
        ]),
      );
      console.log('[BackgroundTask] Cleared background data');
    } catch (error) {
      console.error('[BackgroundTask] Failed to clear data:', error);
    }
  }

  /**
   * Task 등록 상태 확인
   */
  async isTaskRegistered(): Promise<boolean> {
    return await TaskManager.isTaskRegisteredAsync(BACKGROUND_LOCATION_TASK);
  }

  /**
   * 백그라운드 실행 중인지 확인
   */
  async isRunning(): Promise<boolean> {
    const session = await this.getCurrentSession();
    return session?.shouldProcessLocations ?? false;
  }
}

// Singleton export
export const backgroundTaskService = BackgroundTaskService.getInstance();
