import { isAxiosError, type AxiosRequestConfig } from 'axios';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import type { RunningRecord } from '~/features/running/models/RunningRecord';
import { apiClient } from '~/services/api/client';
import { SessionSupersededError } from '~/utils/storage/errors';
import { canResumeMcpInstall, getMcpPairingScheme } from '../mcpAppProfile';

const REQUESTS = '/mcp/authorization-requests';
const CONNECTIONS = '/mcp/connections';
const sources = [
  'LIVE',
  'HEALTH',
  'GARMIN',
  'APPLE_WATCH',
  'WEAR_OS',
] as const satisfies readonly NonNullable<RunningRecord['source']>[];
const scope = 'runs:read';

export type McpSource = (typeof sources)[number];
export type McpDecision = 'approve' | 'deny';

interface McpPermission {
  clientId: string;
  clientName: string;
  scope: typeof scope;
  sources: McpSource[];
  expiresAt: string;
}

export interface McpConsentPreview extends McpPermission {
  request: string;
  userCode: string;
  resource: string;
}

export interface McpConnection extends McpPermission {
  connectedAt: string;
}

export class McpConnectionError extends Error {
  constructor(
    readonly code:
      'unavailable' | 'invalid-code' | 'invalid-response' | 'request-failed' | 'rate-limited',
  ) {
    super(code);
    this.name = 'McpConnectionError';
  }
}

export function isMcpPairingCode(value: unknown): value is string {
  return typeof value === 'string' && value.length === 8 && /^[0-9]{8}$/.test(value);
}

export function isMcpInstallId(value: string): boolean {
  return value.length === 43 && !/[^A-Za-z0-9_-]/.test(value);
}

function isOpaqueId(value: unknown): value is string {
  return (
    typeof value === 'string' && value.length > 0 && value.length <= 100 && !/[^\w-]/.test(value)
  );
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function isMcpSource(value: unknown): value is McpSource {
  return sources.some((source) => source === value);
}

function readObject(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new McpConnectionError('invalid-response');
  }
  return value as Record<string, unknown>;
}

function readPermission(data: Record<string, unknown>): McpPermission {
  const { clientId, clientName, scope: grantedScope, sources: grantedSources, expiresAt } = data;
  if (
    !isOpaqueId(clientId) ||
    typeof clientName !== 'string' ||
    !clientName.trim() ||
    clientName.length > 100 ||
    grantedScope !== scope ||
    !Array.isArray(grantedSources) ||
    !grantedSources.every(isMcpSource) ||
    !isTimestamp(expiresAt)
  ) {
    throw new McpConnectionError('invalid-response');
  }
  return { clientId, clientName, scope, sources: grantedSources, expiresAt };
}

function readPreview(value: unknown, code: string): McpConsentPreview {
  const data = readObject(value);
  const { request, userCode, resource } = data;
  if (!isOpaqueId(request) || userCode !== code || typeof resource !== 'string') {
    throw new McpConnectionError('invalid-response');
  }
  return { ...readPermission(data), request, userCode, resource };
}

function readConnections(value: unknown): McpConnection[] {
  if (!Array.isArray(value)) throw new McpConnectionError('invalid-response');
  return value.map((item: unknown) => {
    const data = readObject(item);
    if (!isTimestamp(data.connectedAt)) throw new McpConnectionError('invalid-response');
    return { ...readPermission(data), connectedAt: data.connectedAt };
  });
}

async function withSession<T>(
  snapshot: SessionSnapshot,
  signal: AbortSignal | undefined,
  run: (config: AxiosRequestConfig) => Promise<T>,
): Promise<T> {
  if (!getMcpPairingScheme()) throw new McpConnectionError('unavailable');
  if (snapshot.userId === null || !isSessionCurrent(snapshot)) throw new SessionSupersededError();
  const config = { sessionSnapshot: snapshot, ...(signal ? { signal } : {}) };
  try {
    const result = await run(config);
    if (!isSessionCurrent(snapshot)) throw new SessionSupersededError();
    return result;
  } catch (error) {
    if (!isSessionCurrent(snapshot)) throw new SessionSupersededError();
    if (error instanceof McpConnectionError || error instanceof SessionSupersededError) throw error;
    if (isAxiosError(error) && error.response?.status === 429)
      throw new McpConnectionError('rate-limited');
    throw new McpConnectionError('request-failed');
  }
}

export const mcpConnectionApi = {
  resumeInstall(
    snapshot: SessionSnapshot,
    installId: string,
    signal: AbortSignal,
  ): Promise<string> {
    return withSession(snapshot, signal, async (config) => {
      if (!canResumeMcpInstall()) throw new McpConnectionError('unavailable');
      if (!isMcpInstallId(installId)) throw new McpConnectionError('invalid-code');
      const { data } = await apiClient.post<unknown>(`${REQUESTS}/preview`, { installId }, config);
      const result = readObject(data);
      if (Object.keys(result).length !== 1 || !isMcpPairingCode(result.userCode)) {
        throw new McpConnectionError('invalid-response');
      }
      return result.userCode;
    });
  },

  preview(
    snapshot: SessionSnapshot,
    code: string,
    signal?: AbortSignal,
  ): Promise<McpConsentPreview> {
    return withSession(snapshot, signal, async (config) => {
      if (!isMcpPairingCode(code)) throw new McpConnectionError('invalid-code');
      const { data } = await apiClient.post<unknown>(`${REQUESTS}/preview`, { code }, config);
      return readPreview(data, code);
    });
  },

  decide(snapshot: SessionSnapshot, request: string, decision: McpDecision): Promise<void> {
    return withSession(snapshot, undefined, async (config) => {
      if (!isOpaqueId(request)) throw new McpConnectionError('invalid-response');
      await apiClient.post(REQUESTS, { request, decision }, config);
    });
  },

  list(snapshot: SessionSnapshot, signal?: AbortSignal): Promise<McpConnection[]> {
    return withSession(snapshot, signal, async (config) => {
      const { data } = await apiClient.get<unknown>(CONNECTIONS, config);
      return readConnections(data);
    });
  },

  revoke(snapshot: SessionSnapshot, clientId: string): Promise<void> {
    return withSession(snapshot, undefined, async (config) => {
      if (!isOpaqueId(clientId)) throw new McpConnectionError('invalid-response');
      await apiClient.delete(`${CONNECTIONS}/${clientId}`, config);
    });
  },
};
