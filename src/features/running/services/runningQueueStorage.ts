import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * AsyncStorage 키
 */
export const RUNNING_STORAGE_KEYS = {
  PENDING_UPLOADS: '@pending_running_uploads',
  PENDING_SEGMENT_UPLOADS: '@pending_segment_uploads', // 세그먼트 업로드 대기열
  FAILED_UPLOADS: '@failed_running_uploads',
  PENDING_SHOE_PATCHES: '@pending_running_shoe_patches',
  OFFLINE_MODE: '@offline_mode',
} as const;

export const RUNNING_QUEUE_KEYS: readonly string[] = [
  RUNNING_STORAGE_KEYS.PENDING_UPLOADS,
  RUNNING_STORAGE_KEYS.PENDING_SEGMENT_UPLOADS,
  RUNNING_STORAGE_KEYS.FAILED_UPLOADS,
  RUNNING_STORAGE_KEYS.PENDING_SHOE_PATCHES,
];

let writes: Promise<unknown> = Promise.resolve();

export function enqueueRunningWrite<T>(action: () => Promise<T>): Promise<T> {
  const result = writes.then(action);
  writes = result.catch(() => undefined);
  return result;
}

/** 탈퇴 전에 시작한 저장이 끝난 뒤, 탈퇴한 계정의 기록만 정리한다. */
export function removeWithdrawnUserRuns(userId: number): Promise<void> {
  return enqueueRunningWrite(async () => {
    for (const key of RUNNING_QUEUE_KEYS) {
      const raw = await AsyncStorage.getItem(key);
      if (raw === null) continue;
      const records: { ownerUserId?: number }[] = JSON.parse(raw);
      const retained = records.filter((record) => record.ownerUserId !== userId);
      if (retained.length !== records.length) {
        await AsyncStorage.setItem(key, JSON.stringify(retained));
      }
    }
  });
}
