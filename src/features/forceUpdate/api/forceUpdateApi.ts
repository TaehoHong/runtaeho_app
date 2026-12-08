import axios from 'axios';
import { systemInfoManager } from '~/shared/utils/SystemInfoManager';
import { API_CONFIG } from '~/services/api/config';
import type { Platform, VersionCheckResponse } from '../models/ForceUpdateState';
import { FORCE_UPDATE_CONFIG, getCurrentPlatform } from '../constants';

/**
 * 강제 업데이트 API 서비스
 */

/**
 * 현재 앱 버전 가져오기
 */
export function getAppVersion(): string {
  return systemInfoManager.getAppVersion();
}

/**
 * 버전 체크 API 호출
 */
export async function checkVersionFromServer(
  platform: Platform = getCurrentPlatform(),
  currentVersion: string = getAppVersion(),
): Promise<VersionCheckResponse> {
  const url = `${API_CONFIG.BASE_URL}/app/version-check`;

  const response = await axios.get<VersionCheckResponse>(url, {
    params: {
      platform,
      currentVersion,
    },
    timeout: FORCE_UPDATE_CONFIG.API_TIMEOUT,
    headers: {
      'Content-Type': 'application/json',
      'x-requires-auth': 'false', // 인증 불필요
    },
  });

  return response.data;
}
