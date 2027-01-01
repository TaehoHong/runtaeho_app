/**
 * Location Service
 * iOS LocationService.swift에서 마이그레이션
 * GPS 추적 및 거리 계산 담당
 */

import * as ExpoLocation from 'expo-location';
import { AppState, Platform } from 'react-native';
import { type Location, createLocationFromPosition } from '../models/Location';
import {
  cloneGpsFilterState,
  DEFAULT_GPS_FILTER_CONFIG,
  createInitialGpsFilterState,
  reduceGpsSample,
  type GpsFilterState,
  type GpsPaceSignal,
  createGpsSample,
  createGpsPaceSignal,
} from './gps/GpsFilter';
import { getGpsCorrectionStrategy } from './gps/GpsCorrectionStrategy';
import {
  DEFAULT_PACE_FUSION_CONFIG,
  consumePaceSignal,
  createInitialPaceAccumulatorState,
  type PaceAccumulatorState,
} from './gps/PaceFusion';

const INITIAL_RECOVERY_MS = { silence: 10_000, error: 3_000 };
const MAX_RECOVERY_MS = 60_000;
export const RUN_PREVIEW_MS = 10_000;

/**
 * 위치 추적 설정
 */
interface LocationConfig {
  accuracy: ExpoLocation.LocationAccuracy;
  timeInterval: number; // milliseconds
  distanceInterval: number; // meters
  maximumAcceptableAccuracy: number; // meters
  maximumReasonableSpeed: number; // km/h
  minimumDistanceForUpdate: number; // meters
}

/**
 * 위치 추적 데이터
 */
export interface LocationTrackingData {
  currentLocation: Location | null;
  totalDistance: number; // meters
  currentSpeed: number; // km/h
  averageSpeed: number; // km/h
  accuracy: number; // meters
  isTracking: boolean;
}

export type LocationPaceSignal = GpsPaceSignal;

export interface LocationTrackingSeed {
  startPaused?: boolean;
  filterState?: GpsFilterState;
  paceState?: PaceAccumulatorState;
  distanceOffsetMeters?: number;
  resumedAt?: number;
}

/**
 * 위치 서비스
 * iOS LocationService와 동일한 로직
 */
export class LocationService {
  private static instance: LocationService;

  // Configuration
  private config: LocationConfig = {
    accuracy: ExpoLocation.Accuracy.BestForNavigation,
    timeInterval: 1000, // 1초
    distanceInterval: 0, // 정지 신호와 짧은 이동도 수신
    maximumAcceptableAccuracy: DEFAULT_GPS_FILTER_CONFIG.maxAccuracyMeters,
    maximumReasonableSpeed: DEFAULT_GPS_FILTER_CONFIG.maxSpeedKmh,
    minimumDistanceForUpdate: DEFAULT_GPS_FILTER_CONFIG.minDistanceMeters,
  };

  // Tracking state
  private isTracking: boolean = false;
  private isPaused: boolean = false;
  private warmupTimer: ReturnType<typeof setTimeout> | undefined;
  private resumedAt: number | null = null;
  private watchSubscription: ExpoLocation.LocationSubscription | null = null;
  private watchGeneration = 0;
  private watchPending = false;
  private recoveryTimer: ReturnType<typeof setTimeout> | null = null;
  private recoveryDelays = { ...INITIAL_RECOVERY_MS };

  // Location data
  private locations: Location[] = [];
  private gpsFilterState: GpsFilterState = createInitialGpsFilterState();
  private lastValidLocation: Location | null = null;
  private totalDistance: number = 0;
  private speedReadings: number[] = [];
  private latestPaceSignal: LocationPaceSignal | null = null;
  private paceState = createInitialPaceAccumulatorState();
  private distanceOffsetMeters = 0;

  // Validation
  private consecutiveInvalidReadings: number = 0;
  private readonly maxConsecutiveInvalidReadings: number = 5;

  // Callbacks
  private locationCallbacks: Set<(location: Location) => void> = new Set();
  private trackingDataCallbacks: Set<(data: LocationTrackingData) => void> = new Set();
  private paceSignalCallbacks: Set<(signal: LocationPaceSignal) => void> = new Set();

  private constructor() {}

  /**
   * Singleton 인스턴스
   */
  static getInstance(): LocationService {
    if (!LocationService.instance) {
      LocationService.instance = new LocationService();
    }
    return LocationService.instance;
  }

  /**
   * 권한 확인
   */
  async checkPermissions(): Promise<ExpoLocation.PermissionResponse> {
    return await ExpoLocation.getForegroundPermissionsAsync();
  }

  // A preview never asks for permissions, opens Android settings or records a point.
  warmUp(): () => void {
    if (this.isTracking || this.warmupTimer != null) return () => {};
    const release = () => {
      if (this.warmupTimer !== timer) return;
      this.stopTracking();
    };
    const timer = setTimeout(release, RUN_PREVIEW_MS);
    this.warmupTimer = timer;
    void Promise.all([this.checkPermissions(), ExpoLocation.hasServicesEnabledAsync()])
      .then(async ([permission, enabled]) => {
        if (this.warmupTimer !== timer) return;
        if (!permission.granted || !enabled || AppState.currentState !== 'active') return release();
        this.resetTrackingState({});
        this.isTracking = true;
        this.isPaused = true;
        await this.subscribeToPosition(false);
      })
      .catch(release);
    return release;
  }

  async startTracking(seed: LocationTrackingSeed = {}): Promise<void> {
    if (this.warmupTimer != null) {
      clearTimeout(this.warmupTimer);
      this.warmupTimer = undefined;
      // Reuse only a registered subscription. An unfinished preview may still fail.
      if (this.watchSubscription && seed.startPaused) return;
      this.stopTracking();
    }
    const generation = this.watchGeneration;
    const permission = await this.checkPermissions();
    if (generation !== this.watchGeneration) return;
    if (!permission.granted) {
      throw new Error('Foreground location permission required');
    }

    if (this.isTracking) {
      console.warn('Location tracking already active');
      return;
    }

    // 상태 초기화
    this.resetTrackingState(seed);
    this.isTracking = true;
    this.isPaused = seed.startPaused ?? false;
    this.recoveryDelays = { ...INITIAL_RECOVERY_MS };

    await this.subscribeToPosition(false);
  }

  private clearRecoveryTimer(): void {
    if (this.recoveryTimer !== null) clearTimeout(this.recoveryTimer);
    this.recoveryTimer = null;
  }

  private scheduleRecovery(
    reason: keyof typeof INITIAL_RECOVERY_MS = 'silence',
    delayMs = this.recoveryDelays[reason],
  ): void {
    this.clearRecoveryTimer();
    if (!this.isCurrentlyTracking || this.watchPending) return;
    const timer = setTimeout(async () => {
      const available =
        AppState.currentState === 'active' &&
        (await Promise.all([this.checkPermissions(), ExpoLocation.hasServicesEnabledAsync()])
          .then(([permission, enabled]) => permission.granted && enabled)
          .catch(() => false));
      // Pause, stop or a new fix can supersede the checks while native calls are pending.
      if (this.recoveryTimer !== timer) return;
      if (!available || AppState.currentState !== 'active') {
        this.scheduleRecovery(reason, INITIAL_RECOVERY_MS.silence);
        return;
      }
      this.recoveryDelays[reason] = Math.min(this.recoveryDelays[reason] * 2, MAX_RECOVERY_MS);
      await this.subscribeToPosition(true);
    }, delayMs);
    this.recoveryTimer = timer;
  }

  private async subscribeToPosition(recovering: boolean): Promise<void> {
    const generation = ++this.watchGeneration;
    this.watchSubscription?.remove();
    this.watchSubscription = null;
    this.watchPending = true;
    let failed = false;
    const strategy = getGpsCorrectionStrategy({
      platform: Platform.OS,
      source: 'foreground',
    });
    const locationOptions = {
      ...strategy.getLocationOptions(),
      accuracy: this.config.accuracy,
      ...(Platform.OS === 'android' && { timeInterval: this.config.timeInterval }),
      ...((recovering || this.warmupTimer != null) &&
        Platform.OS === 'android' && { mayShowUserSettingsDialog: false }),
      distanceInterval: this.config.distanceInterval,
    };

    try {
      const subscription = await ExpoLocation.watchPositionAsync(
        locationOptions,
        (position) => {
          if (generation === this.watchGeneration && !failed) this.updateLocation(position);
        },
        () => {
          if (generation !== this.watchGeneration || failed) return;
          failed = true;
          if (this.warmupTimer != null) return this.stopTracking();
          this.scheduleRecovery('error');
        },
      );
      if (generation !== this.watchGeneration) {
        subscription.remove();
        return;
      }
      this.watchSubscription = subscription;
    } catch (error) {
      if (generation !== this.watchGeneration) return;
      if (!recovering) {
        this.stopTracking();
        throw error;
      }
      failed = true;
    }
    this.watchPending = false;
    this.scheduleRecovery(failed ? 'error' : 'silence');
    if (!recovering) {
      console.log('[LocationService] Tracking started');
      this.notifyTrackingDataUpdate();
    }
  }

  /**
   * 추적 일시정지
   */
  pauseTracking(): void {
    if (!this.isTracking) return;

    this.isPaused = true;
    this.clearRecoveryTimer();
    this.latestPaceSignal = null;
    this.paceState = createInitialPaceAccumulatorState();
    console.log('[LocationService] Tracking paused');
    this.notifyTrackingDataUpdate();
  }

  /**
   * 추적 재개
   */
  resumeTracking(resumedAt = Date.now()): void {
    if (!this.isTracking || !this.isPaused) return;

    this.resumedAt = resumedAt;
    this.gpsFilterState = createInitialGpsFilterState();
    this.latestPaceSignal = null;
    this.paceState = createInitialPaceAccumulatorState();
    this.isPaused = false;
    this.recoveryDelays = { ...INITIAL_RECOVERY_MS };
    this.scheduleRecovery();
    console.log('[LocationService] Tracking resumed');
    this.notifyTrackingDataUpdate();
  }

  /**
   * 추적 중지
   */
  stopTracking(): void {
    clearTimeout(this.warmupTimer);
    this.warmupTimer = undefined;
    this.watchGeneration++;
    this.watchPending = false;
    this.clearRecoveryTimer();
    if (this.watchSubscription) {
      this.watchSubscription.remove();
      this.watchSubscription = null;
    }

    this.isTracking = false;
    this.isPaused = false;
    this.resumedAt = null;

    console.log('[LocationService] Tracking stopped');
    this.notifyTrackingDataUpdate();
  }

  /**
   * 위치 업데이트 처리
   */
  private updateLocation(position: ExpoLocation.LocationObject): void {
    if (!this.isTracking || this.isPaused) return;
    if (this.resumedAt !== null && position.timestamp < this.resumedAt) return;

    // A delayed first fix must not backdate the clock or seed a stale route.
    if (
      !this.gpsFilterState.lastAcceptedSample &&
      (position.coords.accuracy == null ||
        Date.now() - position.timestamp >= DEFAULT_PACE_FUSION_CONFIG.signalExpirySeconds * 1000)
    ) {
      return;
    }

    const location = createLocationFromPosition(position);
    const currentSample = createGpsSample(position);

    const { result: filterResult, nextState } = reduceGpsSample(
      this.gpsFilterState,
      currentSample,
      {
        ...getGpsCorrectionStrategy({
          platform: Platform.OS,
          source: 'foreground',
        }).getFilterConfig(),
        maxAccuracyMeters: this.config.maximumAcceptableAccuracy,
        minDistanceMeters: this.config.minimumDistanceForUpdate,
        maxSpeedKmh: this.config.maximumReasonableSpeed,
      },
    );

    this.gpsFilterState = nextState;

    // A new stationary or imprecise fix is still a live stream. Replaying a
    // cached fix after resubscription must not restart the recovery delay.
    if (
      filterResult.reason !== 'INVALID_TIMESTAMP' &&
      filterResult.reason !== 'INVALID_COORDINATE'
    ) {
      this.recoveryDelays = { ...INITIAL_RECOVERY_MS };
      this.scheduleRecovery();
    }

    if (filterResult.acceptedForPace) {
      this.latestPaceSignal = createGpsPaceSignal(
        currentSample,
        filterResult,
        this.totalDistance + (filterResult.acceptedForDistance ? filterResult.distanceMeters : 0),
      );
      if (this.latestPaceSignal) {
        this.paceState = consumePaceSignal(this.paceState, {
          ...this.latestPaceSignal,
          ...(this.latestPaceSignal.distanceMeters !== undefined && {
            distanceMeters: this.distanceOffsetMeters + this.latestPaceSignal.distanceMeters,
          }),
        });
        this.paceSignalCallbacks.forEach((callback) => callback(this.latestPaceSignal!));
      }
    }

    if (filterResult.acceptedForPath) {
      this.locations.push(location);
      this.lastValidLocation = location;
      this.locationCallbacks.forEach((callback) => callback(location));
    }

    if (filterResult.acceptedForDistance) {
      this.totalDistance += filterResult.distanceMeters;

      this.speedReadings.push(filterResult.speedMps);
      if (this.speedReadings.length > 30) {
        this.speedReadings.shift();
      }

      this.consecutiveInvalidReadings = 0;
      this.notifyTrackingDataUpdate();

      console.log(
        `[LocationService] Distance: ${filterResult.distanceMeters.toFixed(2)}m, ` +
          `Total: ${this.totalDistance.toFixed(2)}m, ` +
          `Speed: ${(filterResult.speedMps * 3.6).toFixed(1)} km/h`,
      );
      return;
    }

    if (filterResult.reason !== 'NO_PREVIOUS_SAMPLE') {
      this.consecutiveInvalidReadings++;
      console.log(`[LocationService] Invalid location update ignored (${filterResult.reason})`);
      if (this.consecutiveInvalidReadings >= this.maxConsecutiveInvalidReadings) {
        console.warn('[LocationService] Too many consecutive invalid readings');
      }
    }

    if (filterResult.acceptedForPath) {
      this.notifyTrackingDataUpdate();
    }
  }

  /**
   * 상태 초기화
   */
  private resetTrackingState(seed: LocationTrackingSeed = {}): void {
    this.locations = [];
    this.resumedAt = seed.resumedAt ?? null;
    this.gpsFilterState = createInitialGpsFilterState(seed.filterState);
    this.lastValidLocation = null;
    this.totalDistance = 0;
    this.speedReadings = [];
    this.consecutiveInvalidReadings = 0;
    this.latestPaceSignal = null;
    this.paceState = createInitialPaceAccumulatorState(seed.paceState);
    this.distanceOffsetMeters = seed.distanceOffsetMeters ?? 0;
  }

  /**
   * 평균 속도 계산
   */
  private calculateAverageSpeed(): number {
    if (this.speedReadings.length === 0) return 0;

    const sum = this.speedReadings.reduce((acc, speed) => acc + speed, 0);
    return (sum / this.speedReadings.length) * 3.6; // km/h
  }

  /**
   * 현재 추적 데이터 반환
   */
  getCurrentTrackingData(): LocationTrackingData {
    const currentLocation = this.locations[this.locations.length - 1] || null;
    const currentSpeed = (this.latestPaceSignal?.speedMps ?? currentLocation?.speed ?? 0) * 3.6;
    const averageSpeed = this.calculateAverageSpeed();
    const accuracy = currentLocation?.accuracy || 0;

    return {
      currentLocation,
      totalDistance: this.totalDistance,
      currentSpeed,
      averageSpeed,
      accuracy,
      isTracking: this.isTracking && !this.isPaused,
    };
  }

  /**
   * 위치 업데이트 구독
   */
  subscribeToLocation(callback: (location: Location) => void): () => void {
    this.locationCallbacks.add(callback);
    return () => {
      this.locationCallbacks.delete(callback);
    };
  }

  /**
   * 추적 데이터 업데이트 구독
   */
  subscribeToTrackingData(callback: (data: LocationTrackingData) => void): () => void {
    this.trackingDataCallbacks.add(callback);
    return () => {
      this.trackingDataCallbacks.delete(callback);
    };
  }

  /**
   * 실시간 페이스 신호 구독
   */
  subscribeToPaceSignal(callback: (signal: LocationPaceSignal) => void): () => void {
    this.paceSignalCallbacks.add(callback);
    return () => {
      this.paceSignalCallbacks.delete(callback);
    };
  }

  /**
   * 추적 데이터 업데이트 알림
   */
  private notifyTrackingDataUpdate(): void {
    const data = this.getCurrentTrackingData();
    this.trackingDataCallbacks.forEach((callback) => callback(data));
  }

  /**
   * 현재 상태 getter
   */
  get totalDistanceMeters(): number {
    return this.totalDistance;
  }

  getGpsFilterState(): GpsFilterState {
    return cloneGpsFilterState(this.gpsFilterState);
  }

  get allLocations(): Location[] {
    return [...this.locations];
  }

  get isCurrentlyTracking(): boolean {
    return this.isTracking && !this.isPaused;
  }

  get isCurrentlyPaused(): boolean {
    return this.isPaused;
  }

  getLatestPaceSignal(): LocationPaceSignal | null {
    return this.latestPaceSignal;
  }

  getPaceState(): PaceAccumulatorState {
    return createInitialPaceAccumulatorState(this.paceState);
  }

  /**
   * 설정 업데이트 (선택사항)
   */
  updateConfig(config: Partial<LocationConfig>): void {
    this.config = { ...this.config, ...config };
  }
}

// Singleton export
export const locationService = LocationService.getInstance();
