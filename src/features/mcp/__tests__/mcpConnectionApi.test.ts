import Constants from 'expo-constants';
import { isSessionCurrent } from '~/features/auth/stores/authStore';
import { apiClient } from '~/services/api/client';
import { mcpConnectionApi } from '../api/mcpConnectionApi';

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { env: 'development' }, scheme: 'runtaeho-dev' } },
}));
jest.mock('~/features/auth/stores/authStore', () => ({ isSessionCurrent: jest.fn() }));
jest.mock('~/services/api/client', () => ({
  apiClient: { get: jest.fn(), post: jest.fn(), delete: jest.fn() },
}));

const snapshot = { generation: 2, userId: 7 };
const preview = {
  request: 'a'.repeat(43),
  userCode: '01234567',
  clientId: 'sample-ai',
  clientName: 'Sample AI',
  scope: 'runs:read',
  sources: ['LIVE', 'GARMIN'],
  resource: 'https://development.example.test/mcp',
  expiresAt: '2040-05-01T00:04:00Z',
};

beforeEach(() => {
  Constants.expoConfig!.extra!.env = 'development';
  jest.mocked(isSessionCurrent).mockReturnValue(true);
});

it('sends the exact eight-digit code in an authenticated body and verifies the result', async () => {
  jest.mocked(apiClient.post).mockResolvedValue({ data: preview });

  await expect(mcpConnectionApi.preview(snapshot, '01234567')).resolves.toEqual(preview);
  expect(apiClient.post).toHaveBeenCalledWith(
    '/mcp/authorization-requests/preview',
    { code: '01234567' },
    { sessionSnapshot: snapshot },
  );
});

it.each(['1234567', '01234567\n', '１２３４５６７８'])(
  'blocks an invalid code %p before sending it',
  async (code) => {
    await expect(mcpConnectionApi.preview(snapshot, code)).rejects.toMatchObject({
      code: 'invalid-code',
    });
    expect(apiClient.post).not.toHaveBeenCalled();
  },
);

it.each([
  ['user code', { userCode: '87654321' }],
  ['scope', { scope: 'runs:write' }],
  ['source list', { sources: ['LIVE', 'UNKNOWN_SOURCE'] }],
] as const)(
  'declines to present a consent response with an unverified %s',
  async (_case, untrusted) => {
    jest.mocked(apiClient.post).mockResolvedValue({ data: { ...preview, ...untrusted } });

    await expect(mcpConnectionApi.preview(snapshot, '01234567')).rejects.toMatchObject({
      code: 'invalid-response',
    });
  },
);

it.each(['approve', 'deny'] as const)(
  'sends only the explicit %s decision and drops browser continuation data',
  async (decision) => {
    jest
      .mocked(apiClient.post)
      .mockResolvedValue({ data: { continueUrl: 'https://example.test/?private-marker' } });

    await expect(
      mcpConnectionApi.decide(snapshot, preview.request, decision),
    ).resolves.toBeUndefined();
    expect(apiClient.post).toHaveBeenCalledWith(
      '/mcp/authorization-requests',
      { request: preview.request, decision },
      { sessionSnapshot: snapshot },
    );
  },
);

it('does not disclose a pending preview to a replacement member session', async () => {
  jest.mocked(apiClient.post).mockImplementationOnce(async () => {
    jest.mocked(isSessionCurrent).mockReturnValue(false);
    return { data: preview };
  });

  await expect(mcpConnectionApi.preview(snapshot, '01234567')).rejects.toMatchObject({
    name: 'SessionSupersededError',
  });
});

it('keeps transport error details out of feature errors', async () => {
  jest.mocked(apiClient.post).mockRejectedValue({
    message: 'private-marker',
    config: { data: { code: '01234567' } },
  });

  const failure = await mcpConnectionApi
    .preview(snapshot, '01234567')
    .catch((error: unknown) => error);
  expect(failure).toMatchObject({ code: 'request-failed' });
  expect(String(failure)).not.toContain('private-marker');
  expect(failure).not.toHaveProperty('config');
});

it('uses the same member session for management and restricts the client path segment', async () => {
  const { clientId, clientName, scope, sources, expiresAt } = preview;
  const connections = [
    { clientId, clientName, scope, sources, expiresAt, connectedAt: '2026-05-01T00:00:00Z' },
  ];
  jest.mocked(apiClient.get).mockResolvedValue({ data: connections });
  jest.mocked(apiClient.delete).mockResolvedValue({});

  await expect(mcpConnectionApi.list(snapshot)).resolves.toEqual(connections);
  await expect(mcpConnectionApi.revoke(snapshot, clientId)).resolves.toBeUndefined();
  await expect(mcpConnectionApi.revoke(snapshot, '../other')).rejects.toMatchObject({
    code: 'invalid-response',
  });
  expect(apiClient.get).toHaveBeenCalledWith('/mcp/connections', { sessionSnapshot: snapshot });
  expect(apiClient.delete).toHaveBeenCalledTimes(1);
  expect(apiClient.delete).toHaveBeenCalledWith('/mcp/connections/sample-ai', {
    sessionSnapshot: snapshot,
  });
});

it('blocks the feature in a production app manifest even with a development scheme', async () => {
  Constants.expoConfig!.extra!.env = 'production';

  await expect(mcpConnectionApi.list(snapshot)).rejects.toMatchObject({ code: 'unavailable' });
  expect(apiClient.get).not.toHaveBeenCalled();
});
