import { isAxiosError } from 'axios';
import { checkVersionFromServer, getAppVersion } from '~/features/forceUpdate/api/forceUpdateApi';
import { getCurrentPlatform } from '~/features/forceUpdate/constants';
import { ForceUpdateStatus } from '~/features/forceUpdate/models/ForceUpdateState';
import { useForceUpdateStore } from '~/features/forceUpdate/stores/forceUpdateStore';

export class AvatarVersionBlockedError extends Error {}

function versionCheckFailed(error: unknown): never {
  const store = useForceUpdateStore.getState();
  if (store.status !== ForceUpdateStatus.UPDATE_REQUIRED) {
    store.setChecking('manual');
    store.setError(error instanceof Error ? error : new Error('Version check failed'));
  }
  throw new AvatarVersionBlockedError();
}

// 구매와 착장 저장 사이에도 최소 버전이 바뀔 수 있어 각 요청 직전에 확인한다.
export async function withAvatarVersion<T>(
  write: (headers: Record<string, string>) => Promise<T>,
): Promise<T> {
  const platform = getCurrentPlatform();
  const version = getAppVersion();
  const store = useForceUpdateStore.getState();
  let result;
  try {
    result = await checkVersionFromServer(platform, version);
    if (typeof result?.forceUpdate !== 'boolean') throw new Error('Invalid version response');
  } catch (error) {
    versionCheckFailed(error);
  }

  if (result.forceUpdate) {
    store.setChecking('manual');
    store.setUpdateRequired(result.minimumVersion, result.message);
    throw new AvatarVersionBlockedError();
  }
  if (useForceUpdateStore.getState().status === ForceUpdateStatus.UPDATE_REQUIRED) {
    throw new AvatarVersionBlockedError();
  }

  try {
    return await write({ 'X-App-Platform': platform, 'X-App-Version': version });
  } catch (error) {
    if (!isAxiosError(error)) throw error;
    if (error.response?.data?.code === 'APP_VERSION_CHECK_FAILED') versionCheckFailed(error);
    if (error.response?.status !== 426) throw error;
    store.setChecking('manual');
    store.setUpdateRequired(null, error.response.data?.message ?? null);
    throw new AvatarVersionBlockedError();
  }
}
