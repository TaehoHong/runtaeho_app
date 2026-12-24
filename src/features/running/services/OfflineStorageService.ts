import { enqueueRunningWrite, RUNNING_STORAGE_KEYS as STORAGE_KEYS } from './runningQueueStorage';
import {
  getSessionSnapshot,
  isSessionCurrent,
  type SessionSnapshot,
} from '~/features/auth/stores/authStore';
import { SessionSupersededError } from '~/utils/storage/errors';
import { runningService, type UpdateRunningRecordShoeParams } from '../api/runningApi';
import {
  getRunningRejectionCode,
  isRunningRejectionCode,
  type RunningRejectionCode,
} from './runningRejection';
/**
 * Offline Storage Service
 * 네트워크 오프라인 시 러닝 데이터 로컬 저장 및 재시도 관리
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { EndRunningRecord } from '../models/EndRunningRecord';
import type { RunningRecord } from '../models/RunningRecord';
import type { RunningRecordItem } from '../models/RunningRecordItem';

/**
 * 대기 중인 업로드 데이터
 */
interface PendingUpload {
  ownerUserId?: number;
  id: string; // UUID
  runningRecordId: number;
  data: RunningRecord;
  segments?: RunningRecordItem[];
  timestamp: number;
  retryCount: number;
  lastError?: string;
}

/**
 * 대기 중인 세그먼트 업로드 데이터
 */
interface PendingSegmentUpload {
  ownerUserId?: number;
  id: string; // UUID
  runningRecordId: number;
  segments: RunningRecordItem[];
  timestamp: number;
  retryCount: number;
  lastError?: string;
}

interface PendingShoePatch extends UpdateRunningRecordShoeParams {
  id: string;
  ownerUserId?: number;
}

type OwnedUpload = { id: string; ownerUserId?: number; runningRecordId: number };

const sameOwnedRecord = (upload: OwnedUpload) => (item: OwnedUpload) =>
  item.ownerUserId === upload.ownerUserId && item.runningRecordId === upload.runningRecordId;

/**
 * Offline Storage Service
 */
export class OfflineStorageService {
  private static instance: OfflineStorageService;
  private replay: Promise<unknown> = Promise.resolve();
  private shoePatches = new Map<number, Promise<unknown>>();
  private activeUploads = new Map<number, SessionSnapshot>();

  private assertSession(session: SessionSnapshot): void {
    if (session.userId === null || !isSessionCurrent(session)) throw new SessionSupersededError();
  }

  private async readQueue<T>(key: string): Promise<T[]> {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  }

  private write<T>(session: SessionSnapshot, action: () => Promise<T>): Promise<T> {
    return enqueueRunningWrite(async () => {
      this.assertSession(session);
      return action();
    });
  }

  private async upsert<T extends OwnedUpload>(
    key: string,
    upload: T,
    session: SessionSnapshot,
  ): Promise<void> {
    await this.write(session, async () => {
      const pending = await this.readQueue<T>(key);
      this.assertSession(session);
      const matches = sameOwnedRecord(upload);
      const remaining = pending.filter((item) => !matches(item));
      await AsyncStorage.setItem(key, JSON.stringify([...remaining, upload]));
      this.assertSession(session);
    });
  }

  private async removeOwned(key: string, id: string, session: SessionSnapshot): Promise<void> {
    await this.write(session, async () => {
      const pending = await this.readQueue<OwnedUpload>(key);
      this.assertSession(session);
      await AsyncStorage.setItem(
        key,
        JSON.stringify(
          pending.filter((item) => item.id !== id || item.ownerUserId !== session.userId),
        ),
      );
      this.assertSession(session);
    });
  }

  private async claim(
    key: string,
    upload: OwnedUpload,
    session: SessionSnapshot,
  ): Promise<boolean> {
    this.assertSession(session);
    if (upload.ownerUserId !== undefined) return upload.ownerUserId === session.userId;
    await runningService.verifyOwnership(upload.runningRecordId, session);
    this.assertSession(session);
    return this.write(session, async () => {
      const pending = await this.readQueue<OwnedUpload>(key);
      this.assertSession(session);
      const current = pending.find((item) => item.id === upload.id);
      if (!current || (current.ownerUserId !== undefined && current.ownerUserId !== session.userId))
        return false;
      current.ownerUserId = session.userId!;
      await AsyncStorage.setItem(key, JSON.stringify(pending));
      this.assertSession(session);
      upload.ownerUserId = session.userId!;
      return true;
    });
  }

  serializeReplay<T>(action: () => Promise<T>): Promise<T> {
    const result = this.replay.then(action);
    this.replay = result.catch(() => undefined);
    return result;
  }

  private constructor() {}

  static getInstance(): OfflineStorageService {
    if (!OfflineStorageService.instance) {
      OfflineStorageService.instance = new OfflineStorageService();
    }
    return OfflineStorageService.instance;
  }

  /**
   * UUID 생성 (간단한 버전)
   */
  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 최종 기록과 세그먼트를 하나의 영속 snapshot으로 저장한다.
   */
  async addPendingUpload(
    runningRecordId: number,
    data: RunningRecord,
    session: SessionSnapshot = getSessionSnapshot(),
    segments?: RunningRecordItem[],
  ): Promise<string> {
    this.assertSession(session);
    const id = this.generateId();
    await this.upsert(
      STORAGE_KEYS.PENDING_UPLOADS,
      {
        id,
        ownerUserId: session.userId!,
        runningRecordId,
        data,
        segments,
        timestamp: Date.now(),
        retryCount: 0,
      },
      session,
    );
    return id;
  }

  async withPendingUpload<T>(
    data: RunningRecord,
    segments: RunningRecordItem[],
    session: SessionSnapshot,
    action: (uploadId: string) => Promise<T>,
  ): Promise<T> {
    this.assertSession(session);
    this.activeUploads.set(data.id, session);
    try {
      const uploadId = await this.addPendingUpload(data.id, data, session, segments);
      return await action(uploadId);
    } finally {
      if (this.activeUploads.get(data.id) === session) this.activeUploads.delete(data.id);
    }
  }

  private isUploadActive(runningRecordId: number): boolean {
    const session = this.activeUploads.get(runningRecordId);
    return session !== undefined && isSessionCurrent(session);
  }

  /**
   * 대기 중인 업로드 목록 조회
   */
  async getPendingUploads(): Promise<PendingUpload[]> {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEYS.PENDING_UPLOADS);
      return data ? JSON.parse(data) : [];
    } catch (error) {
      console.error('[OfflineStorage] Failed to get pending uploads:', error);
      return [];
    }
  }

  async completePendingUpload(
    uploadId: string,
    session: SessionSnapshot,
    result?: EndRunningRecord | void,
  ): Promise<void> {
    await this.write(session, async () => {
      const pending = await this.readQueue<PendingUpload>(STORAGE_KEYS.PENDING_UPLOADS);
      const upload = pending.find(
        (item) => item.id === uploadId && item.ownerUserId === session.userId,
      );
      this.assertSession(session);
      if (!upload) return;
      const matches = sameOwnedRecord(upload);
      const failures = await this.readQueue<PendingUpload>(STORAGE_KEYS.FAILED_UPLOADS);
      this.assertSession(session);

      // 재수락된 구간이 저장된 뒤에만 실패 원본과 종료 대기를 해제한다.
      const segments = upload.segments?.length ? upload.segments : failures.find(matches)?.segments;
      if (result?.acceptanceStatus === 'DUPLICATE') {
        await this.replaceQueuedSegments(upload.runningRecordId, null, session);
        const key = STORAGE_KEYS.PENDING_SHOE_PATCHES;
        const patches = await this.readQueue<PendingShoePatch>(key);
        this.assertSession(session);
        if (patches.some(matches)) {
          await AsyncStorage.setItem(key, JSON.stringify(patches.filter((item) => !matches(item))));
          this.assertSession(session);
        }
      } else if (segments?.length) {
        await this.replaceQueuedSegments(upload.runningRecordId, segments, session);
      }
      if (failures.some(matches)) {
        await AsyncStorage.setItem(
          STORAGE_KEYS.FAILED_UPLOADS,
          JSON.stringify(failures.filter((item) => !matches(item))),
        );
        this.assertSession(session);
      }
      await AsyncStorage.setItem(
        STORAGE_KEYS.PENDING_UPLOADS,
        JSON.stringify(pending.filter((item) => item !== upload)),
      );
      this.assertSession(session);
    });
  }

  /**
   * 업로드 실패 시 재시도 카운트 증가
   */
  async incrementRetryCount(
    uploadId: string,
    errorMessage?: string,
    session: SessionSnapshot = getSessionSnapshot(),
  ): Promise<void> {
    await this.write(session, async () => {
      const pending = await this.readQueue<PendingUpload>(STORAGE_KEYS.PENDING_UPLOADS);
      const upload = pending.find(
        (item) => item.id === uploadId && item.ownerUserId === session.userId,
      );
      if (!upload) return;
      // 통신 실패는 횟수와 관계없이 다음 동기화에서 복구한다.
      upload.retryCount++;
      if (errorMessage !== undefined) upload.lastError = errorMessage;
      this.assertSession(session);
      await AsyncStorage.setItem(STORAGE_KEYS.PENDING_UPLOADS, JSON.stringify(pending));
      this.assertSession(session);
    });
  }

  async rejectPendingUpload(
    uploadId: string,
    code: RunningRejectionCode,
    session: SessionSnapshot,
  ): Promise<void> {
    await this.write(session, async () => {
      const pending = await this.readQueue<PendingUpload>(STORAGE_KEYS.PENDING_UPLOADS);
      const upload = pending.find(
        (item) => item.id === uploadId && item.ownerUserId === session.userId,
      );
      if (!upload) throw new Error('Missing pending running snapshot');
      const failed = await this.readQueue<PendingUpload>(STORAGE_KEYS.FAILED_UPLOADS);
      const segments = await this.readQueue<PendingSegmentUpload>(
        STORAGE_KEYS.PENDING_SEGMENT_UPLOADS,
      );
      const matches = sameOwnedRecord(upload);
      // 구버전은 종료 요약과 GPS를 별도 큐에 보관한다.
      const original = upload.segments?.length
        ? upload.segments
        : (segments.find(matches)?.segments ?? failed.find(matches)?.segments);
      this.assertSession(session);
      await AsyncStorage.setItem(
        STORAGE_KEYS.FAILED_UPLOADS,
        JSON.stringify([
          ...failed.filter((item) => !matches(item)),
          { ...upload, segments: original, lastError: code },
        ]),
      );
      this.assertSession(session);
      await AsyncStorage.multiSet([
        [STORAGE_KEYS.PENDING_UPLOADS, JSON.stringify(pending.filter((item) => item !== upload))],
        [
          STORAGE_KEYS.PENDING_SEGMENT_UPLOADS,
          JSON.stringify(segments.filter((item) => !matches(item))),
        ],
      ]);
      this.assertSession(session);
    });
  }

  /**
   * 실패한 업로드 목록 조회
   */
  async getFailedUploads(): Promise<PendingUpload[]> {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEYS.FAILED_UPLOADS);
      return data ? JSON.parse(data) : [];
    } catch (error) {
      console.error('[OfflineStorage] Failed to get failed uploads:', error);
      return [];
    }
  }

  /**
   * 이전 앱에서 실패로 분류한 일시적 오류를 본인 계정의 대기 큐로 복구
   */
  async retryFailedUpload(uploadId: string, session = getSessionSnapshot()): Promise<void> {
    this.assertSession(session);
    const failed = await this.readQueue<PendingUpload>(STORAGE_KEYS.FAILED_UPLOADS);
    const upload = failed.find(
      (item) =>
        item.id === uploadId &&
        (item.ownerUserId === session.userId || item.ownerUserId === undefined),
    );
    if (!upload || isRunningRejectionCode(upload.lastError)) return;
    if (!(await this.claim(STORAGE_KEYS.FAILED_UPLOADS, upload, session))) return;
    await this.write(session, async () => {
      const currentFailed = await this.readQueue<PendingUpload>(STORAGE_KEYS.FAILED_UPLOADS);
      const current = currentFailed.find(
        (item) => item.id === uploadId && item.ownerUserId === session.userId,
      );
      if (!current || isRunningRejectionCode(current.lastError)) return;
      const pending = await this.readQueue<PendingUpload>(STORAGE_KEYS.PENDING_UPLOADS);
      this.assertSession(session);
      // 이전 버전에서 옮긴 실패분이 새로 저장한 종료 기록을 대체하지 않도록 한다.
      if (
        !pending.some(
          (item) =>
            item.ownerUserId === session.userId && item.runningRecordId === current.runningRecordId,
        )
      ) {
        current.retryCount = 0;
        delete current.lastError;
        pending.push(current);
      }
      await AsyncStorage.multiSet([
        [STORAGE_KEYS.PENDING_UPLOADS, JSON.stringify(pending)],
        [
          STORAGE_KEYS.FAILED_UPLOADS,
          JSON.stringify(currentFailed.filter((item) => item !== current)),
        ],
      ]);
      this.assertSession(session);
    });
  }

  /**
   * 모든 대기 중인 업로드 재시도
   */
  async retryAllPendingUploads(
    uploadFn: (data: RunningRecord) => Promise<EndRunningRecord | void>,
    session: SessionSnapshot = getSessionSnapshot(),
  ): Promise<{ success: number; failed: number }> {
    // 이전 버전은 일시적 실패도 세 번 누적되면 실패 큐로 옮겼다.
    const failedUploads = await this.readQueue<PendingUpload>(STORAGE_KEYS.FAILED_UPLOADS);
    for (const item of failedUploads) {
      if (item.ownerUserId !== undefined && item.ownerUserId !== session.userId) continue;
      if (isRunningRejectionCode(item.lastError)) continue;
      try {
        await this.retryFailedUpload(item.id, session);
      } catch (error) {
        this.assertSession(session);
        // 이전 버전의 미확인 소유권은 검증이 끝날 때까지 원본을 보존한다.
        if (item.ownerUserId !== undefined) throw error;
      }
    }
    const pending = await this.getPendingUploads();
    let success = 0;
    let failed = 0;
    for (const upload of pending) {
      this.assertSession(session);
      try {
        if (!(await this.claim(STORAGE_KEYS.PENDING_UPLOADS, upload, session))) continue;
        this.assertSession(session);
        if (this.isUploadActive(upload.runningRecordId)) continue;
        const result = await uploadFn(upload.data);
        this.assertSession(session);
        await this.completePendingUpload(upload.id, session, result);
        success++;
      } catch (error) {
        this.assertSession(session);
        // Ownership rejection never changes an unclaimed legacy entry.
        if (upload.ownerUserId === session.userId) {
          const rejectionCode = getRunningRejectionCode(error);
          if (rejectionCode) await this.rejectPendingUpload(upload.id, rejectionCode, session);
          else await this.incrementRetryCount(upload.id, 'Upload failed', session);
        }
        failed++;
      }
    }
    return { success, failed };
  }

  /**
   * 오프라인 모드 설정
   */
  async setOfflineMode(isOffline: boolean): Promise<void> {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.OFFLINE_MODE, JSON.stringify(isOffline));
    } catch (error) {
      console.error('[OfflineStorage] Failed to set offline mode:', error);
    }
  }

  /**
   * 오프라인 모드 확인
   */
  async isOfflineMode(): Promise<boolean> {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEYS.OFFLINE_MODE);
      return data ? JSON.parse(data) : false;
    } catch (error) {
      console.error('[OfflineStorage] Failed to check offline mode:', error);
      return false;
    }
  }

  // 소유자가 없는 구버전 기록은 서버에서 소유권을 확인할 수 있도록 포함한다.
  private countForSync(uploads: OwnedUpload[]): number {
    const { userId } = getSessionSnapshot();
    if (userId === null) return 0;
    return uploads.filter((item) => item.ownerUserId === userId || item.ownerUserId === undefined)
      .length;
  }

  /**
   * 대기 중인 업로드 개수
   */
  async getPendingCount(): Promise<number> {
    const pending = await this.getPendingUploads();
    return this.countForSync(pending);
  }

  /**
   * 실패한 업로드 개수
   */
  async getFailedCount(): Promise<number> {
    const failed = await this.getFailedUploads();
    return this.countForSync(failed);
  }

  /**
   * 모든 오프라인 데이터 초기화
   */
  async clearAll(): Promise<void> {
    try {
      await AsyncStorage.multiRemove([
        STORAGE_KEYS.PENDING_UPLOADS,
        STORAGE_KEYS.PENDING_SEGMENT_UPLOADS,
        STORAGE_KEYS.FAILED_UPLOADS,
        STORAGE_KEYS.PENDING_SHOE_PATCHES,
        STORAGE_KEYS.OFFLINE_MODE,
      ]);
      console.log('[OfflineStorage] Cleared all offline data');
    } catch (error) {
      console.error('[OfflineStorage] Failed to clear offline data:', error);
    }
  }

  /**
   * ========================================
   * 세그먼트 업로드 관련 메서드
   * ========================================
   */

  /**
   * 세그먼트 업로드 대기열에 추가
   */
  async addPendingSegmentUpload(
    runningRecordId: number,
    segments: RunningRecordItem[],
    session: SessionSnapshot = getSessionSnapshot(),
  ): Promise<void> {
    await this.write(session, () => this.replaceQueuedSegments(runningRecordId, segments, session));
  }

  // 반드시 다른 대기열 변경과 같은 쓰기 작업 안에서 호출한다. 중복 판정 시에만 null을 넘긴다.
  private async replaceQueuedSegments(
    runningRecordId: number,
    segments: RunningRecordItem[] | null,
    session: SessionSnapshot,
  ): Promise<void> {
    const key = STORAGE_KEYS.PENDING_SEGMENT_UPLOADS;
    const pending = await this.readQueue<PendingSegmentUpload>(key);
    const remaining = pending.filter(
      (item) => item.runningRecordId !== runningRecordId || item.ownerUserId !== session.userId,
    );
    if (segments) {
      remaining.push({
        id: this.generateId(),
        ownerUserId: session.userId!,
        runningRecordId,
        segments,
        timestamp: Date.now(),
        retryCount: 0,
      });
    }
    this.assertSession(session);
    await AsyncStorage.setItem(key, JSON.stringify(remaining));
    this.assertSession(session);
  }

  /**
   * 대기 중인 세그먼트 업로드 목록 조회
   */
  async getPendingSegmentUploads(): Promise<PendingSegmentUpload[]> {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEYS.PENDING_SEGMENT_UPLOADS);
      const pending: PendingSegmentUpload[] = data ? JSON.parse(data) : [];
      // JSON 저장으로 문자열이 된 GPS 시간을 Location 모델의 Date로 복원한다.
      for (const upload of pending) {
        for (const segment of upload.segments) {
          for (const location of segment.locations ?? []) {
            location.timestamp = new Date(location.timestamp);
          }
        }
      }
      return pending;
    } catch (error) {
      console.error('[OfflineStorage] Failed to get pending segment uploads:', error);
      return [];
    }
  }

  /**
   * 세그먼트 업로드 제거
   */
  async removePendingSegmentUpload(
    uploadId: string,
    session: SessionSnapshot = getSessionSnapshot(),
  ): Promise<void> {
    await this.removeOwned(STORAGE_KEYS.PENDING_SEGMENT_UPLOADS, uploadId, session);
  }

  /**
   * 모든 대기 중인 세그먼트 업로드 재시도
   */
  async retryAllPendingSegmentUploads(
    uploadFn: (runningRecordId: number, segments: RunningRecordItem[]) => Promise<void>,
    session: SessionSnapshot = getSessionSnapshot(),
  ): Promise<{ success: number; failed: number }> {
    const pending = await this.getPendingSegmentUploads();
    let success = 0;
    let failed = 0;
    for (const upload of pending) {
      this.assertSession(session);
      try {
        if (isRunningRejectionCode(upload.lastError)) continue;
        if (!(await this.claim(STORAGE_KEYS.PENDING_SEGMENT_UPLOADS, upload, session))) continue;
        const summaries = [
          ...(await this.readQueue<PendingUpload>(STORAGE_KEYS.PENDING_UPLOADS)),
          ...(await this.readQueue<PendingUpload>(STORAGE_KEYS.FAILED_UPLOADS)),
        ];
        this.assertSession(session);
        if (
          this.isUploadActive(upload.runningRecordId) ||
          summaries.some(
            (item) =>
              item.runningRecordId === upload.runningRecordId &&
              (item.ownerUserId === session.userId || item.ownerUserId === undefined),
          )
        )
          continue;
        await uploadFn(upload.runningRecordId, upload.segments);
        this.assertSession(session);
        await this.removePendingSegmentUpload(upload.id, session);
        success++;
      } catch (error) {
        this.assertSession(session);
        const code = getRunningRejectionCode(error);
        if (upload.ownerUserId === session.userId && code) {
          await this.write(session, async () => {
            const key = STORAGE_KEYS.PENDING_SEGMENT_UPLOADS;
            const entries = await this.readQueue<PendingSegmentUpload>(key);
            const entry = entries.find(
              (item) => item.id === upload.id && item.ownerUserId === session.userId,
            );
            if (!entry) return;
            entry.lastError = code;
            this.assertSession(session);
            await AsyncStorage.setItem(key, JSON.stringify(entries));
            this.assertSession(session);
          });
        }
        failed++;
      }
    }
    return { success, failed };
  }

  async addPendingShoePatch(
    runningRecordId: number,
    shoeId: number,
    session: SessionSnapshot = getSessionSnapshot(),
  ): Promise<void> {
    this.assertSession(session);
    await this.upsert(
      STORAGE_KEYS.PENDING_SHOE_PATCHES,
      {
        id: this.generateId(),
        ownerUserId: session.userId!,
        runningRecordId,
        shoeId,
        // Older queued choices keep their original replacement semantics.
        onlyIfUnlinked: true,
      },
      session,
    );
  }

  private serializeShoePatch<T>(runningRecordId: number, action: () => Promise<T>): Promise<T> {
    const previous = this.shoePatches.get(runningRecordId) ?? Promise.resolve();
    const result = previous.then(action);
    const barrier = result.catch(() => undefined);
    this.shoePatches.set(runningRecordId, barrier);
    void barrier.then(() => {
      if (this.shoePatches.get(runningRecordId) === barrier)
        this.shoePatches.delete(runningRecordId);
    });
    return result;
  }

  updateRunningRecordShoe(
    params: UpdateRunningRecordShoeParams,
    session: SessionSnapshot,
  ): Promise<RunningRecord> {
    const key = STORAGE_KEYS.PENDING_SHOE_PATCHES;
    // Capture older queue entries before waiting for any in-flight PATCH.
    const olderIds = this.write(session, async () => {
      const pending = await this.readQueue<PendingShoePatch>(key);
      return new Set(
        pending
          .filter(
            (patch) =>
              patch.ownerUserId === session.userId &&
              patch.runningRecordId === params.runningRecordId,
          )
          .map((patch) => patch.id),
      );
    });
    return this.serializeShoePatch(params.runningRecordId, async () => {
      const ids = await olderIds;
      this.assertSession(session);
      const record = await runningService.updateRunningRecordShoe(params, session);
      if (ids.size > 0 && isSessionCurrent(session)) {
        await this.write(session, async () => {
          const pending = await this.readQueue<PendingShoePatch>(key);
          this.assertSession(session);
          const remaining = pending.filter(
            (patch) =>
              patch.ownerUserId !== session.userId ||
              patch.runningRecordId !== params.runningRecordId ||
              !ids.has(patch.id),
          );
          if (remaining.length !== pending.length) {
            await AsyncStorage.setItem(key, JSON.stringify(remaining));
          }
        });
      }
      return record;
    });
  }

  async retryPendingShoePatches(session: SessionSnapshot): Promise<boolean> {
    const key = STORAGE_KEYS.PENDING_SHOE_PATCHES;
    const patches = await this.readQueue<PendingShoePatch>(key);
    let savedAny = false;
    for (const patch of patches) {
      this.assertSession(session);
      if (patch.ownerUserId !== session.userId) continue;
      try {
        await this.serializeShoePatch(patch.runningRecordId, async () => {
          const pending = await this.readQueue<PendingUpload>(STORAGE_KEYS.PENDING_UPLOADS);
          const failed = await this.readQueue<PendingUpload>(STORAGE_KEYS.FAILED_UPLOADS);
          const current = await this.readQueue<PendingShoePatch>(key);
          this.assertSession(session);
          if (!current.some((item) => item.id === patch.id && item.ownerUserId === session.userId))
            return;
          if (
            [...pending, ...failed].some(
              (item) =>
                item.runningRecordId === patch.runningRecordId &&
                (item.ownerUserId === session.userId || item.ownerUserId === undefined),
            )
          )
            return;
          await runningService.updateRunningRecordShoe(
            {
              runningRecordId: patch.runningRecordId,
              shoeId: patch.shoeId,
              ...(patch.onlyIfUnlinked && { onlyIfUnlinked: true }),
            },
            session,
          );
          this.assertSession(session);
          savedAny = true;
          await this.removeOwned(key, patch.id, session);
        });
      } catch {
        this.assertSession(session);
        console.warn('[OfflineStorage] Shoe update remains pending');
      }
    }
    return savedAny;
  }

  /**
   * 대기 중인 세그먼트 업로드 개수
   */
  async getPendingSegmentCount(): Promise<number> {
    const pending = await this.getPendingSegmentUploads();
    return this.countForSync(pending.filter((item) => !isRunningRejectionCode(item.lastError)));
  }
}

// Singleton export
export const offlineStorageService = OfflineStorageService.getInstance();
