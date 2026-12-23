import profiles from '../../../../scripts/app-profiles.json';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import type { ActivityConnection } from '~/features/activity-connection/models/ActivityConnection';
import { apiClient } from '~/services/api/client';
import {
  getSessionSnapshot,
  isSessionCurrent,
  type SessionSnapshot,
} from '~/features/auth/stores/authStore';
import { SessionSupersededError } from '~/utils/storage/errors';

export interface GarminConnection extends ActivityConnection {
  connectedAt: string | null;
  lastReceivedAt: string | null;
  lastImportedAt: string | null;
  lastImportedCount: number;
  permissionGranted: boolean;
}

interface GarminAuthorization {
  authorizationUrl: string;
  state: string;
  expiresAt: string;
}

function assertSession(snapshot: SessionSnapshot): void {
  if (!isSessionCurrent(snapshot)) throw new SessionSupersededError();
}

async function connection(
  snapshot: SessionSnapshot,
  signal?: AbortSignal,
): Promise<GarminConnection> {
  const { data } = await apiClient.get<GarminConnection>('/garmin/connection', {
    sessionSnapshot: snapshot,
    ...(signal ? { signal } : {}),
  });
  assertSession(snapshot);
  return data;
}

export const garminService = {
  connection(signal?: AbortSignal): Promise<GarminConnection> {
    return connection(getSessionSnapshot(), signal);
  },

  async connect(): Promise<'connected' | 'cancelled'> {
    const snapshot = getSessionSnapshot();
    const appScheme = Linking.resolveScheme({});
    if (!['app', 'runtaeho-dev'].includes(appScheme)) throw new Error('Invalid Garmin app scheme');
    const profile = appScheme === 'runtaeho-dev' ? profiles.develop : profiles.production;
    const returnUrl = `${appScheme}://user/activity-connection`;
    const appReturn = new URL(returnUrl);
    const { data } = await apiClient.post<GarminAuthorization>(
      '/garmin/authorization',
      { appScheme },
      { sessionSnapshot: snapshot },
    );
    assertSession(snapshot);
    const authorization = new URL(data.authorizationUrl);
    if (
      authorization.origin !== 'https://connect.garmin.com' ||
      authorization.pathname !== '/oauth2Confirm' ||
      authorization.searchParams.getAll('redirect_uri').length !== 1 ||
      authorization.searchParams.get('redirect_uri') !== `${profile.apiBaseUrl}/garmin/callback` ||
      authorization.username ||
      authorization.password ||
      authorization.hash ||
      typeof data.state !== 'string' ||
      !data.state.startsWith(`${appScheme}_`) ||
      !/^[A-Za-z0-9_-]{43}$/.test(data.state.slice(appScheme.length + 1)) ||
      authorization.searchParams.get('state') !== data.state
    ) {
      throw new Error('Invalid Garmin authorization');
    }
    const result = await WebBrowser.openAuthSessionAsync(data.authorizationUrl, returnUrl);
    assertSession(snapshot);
    if (result.type === 'cancel' || result.type === 'dismiss') return 'cancelled';
    if (result.type !== 'success') throw new Error('Garmin authorization failed');
    const returned = new URL(result.url);
    if (
      returned.protocol !== appReturn.protocol ||
      returned.hostname !== appReturn.hostname ||
      returned.pathname !== appReturn.pathname ||
      returned.username ||
      returned.password ||
      returned.port ||
      returned.hash ||
      returned.searchParams.getAll('state').length !== 1 ||
      returned.searchParams.get('state') !== data.state ||
      returned.searchParams.getAll('garminResult').length !== 1
    ) {
      throw new Error('Invalid Garmin callback');
    }
    const outcome = returned.searchParams.get('garminResult');
    if (outcome === 'cancelled') return 'cancelled';
    if (outcome !== 'connected') throw new Error('Garmin authorization failed');
    // A deep link is untrusted; the authenticated server remains the source of connection status.
    const verified = await connection(snapshot);
    if (verified.status !== 'CONNECTED' || !verified.permissionGranted)
      throw new Error('Garmin permission required');
    return 'connected';
  },

  async disconnect(): Promise<GarminConnection> {
    const snapshot = getSessionSnapshot();
    const { data } = await apiClient.delete<GarminConnection>('/garmin/connection', {
      sessionSnapshot: snapshot,
    });
    assertSession(snapshot);
    return data;
  },
};
