import { AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { assertQaTokenIsLocal, isUiQaEnabled } from './config';
import { configureQaScenario, qaAdapter, qaTokens } from './fixtures';
import { SilentTokenRefreshService } from '~/features/auth/services/SilentTokenRefreshService';
import { apiClient } from '~/services/api/client';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { tokenRefreshInterceptor } from '~/services/TokenRefreshInterceptor';

jest.mock('~/services/AppResetService', () => ({ resetAllAppData: jest.fn() }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn(),
}));

const request = (url: string, method = 'get', data?: unknown, params?: object) => qaAdapter({
  url, method, data, params, headers: new AxiosHeaders(),
} as InternalAxiosRequestConfig);

beforeEach(() => { configureQaScenario('populated'); });

it('keeps followers separate from the ranking when following and unfollowing in local QA', async () => {
  const code = 'run1234567';
  const { data: runner } = await request('/friends/lookup', 'post', { code });
  expect(runner.following).toBe(false);
  const followers = (await request('/friends/followers')).data;
  expect(followers).toContainEqual(expect.objectContaining({ id: runner.id }));
  const ranked = async () => (await request('/friends/ranking')).data.entries;
  const entry = expect.objectContaining({ id: runner.id });
  expect(await ranked()).not.toContainEqual(entry);
  await request('/friends/following', 'put', { code });
  expect(await ranked()).toContainEqual(entry);
  await request(`/friends/following/${runner.id}`, 'delete');
  expect(await ranked()).not.toContainEqual(entry);
  expect((await request('/friends/followers')).data).toEqual(followers);
});

it('uses a dedicated invite token and only restores pending receipts in local QA', async () => {
  const base = '/friends/invitations';
  const token = 'a'.repeat(32);
  await expect(request(base + '/open', 'post', { token: 'run1234567' }))
    .rejects.toMatchObject({ response: { status: 404 } });
  const { data: own } = await request(base, 'post');
  await expect(request(base + '/open', 'post', own))
    .rejects.toMatchObject({ response: { data: { code: 'CANNOT_FOLLOW_SELF' } } });
  const { data: receipt } = await request(base + '/open', 'post', { token });
  expect((await request(base + '/pending')).data).toEqual([receipt]);
  await request(base + '/dismiss', 'post', { invitationId: receipt.id });
  expect((await request(base + '/pending')).data).toEqual([]);
  await request(base + '/open', 'post', { token });
  await request(base + '/accept', 'post', { invitationId: receipt.id });
  expect((await request(base + '/pending')).data).toEqual([]);
  expect((await request('/friends/following')).data).toContainEqual(receipt.inviter);
});

it('resets local distance sharing when the QA scenario changes', async () => {
  await request('/friends/sharing', 'put', { sharing: true });
  expect((await request('/friends/me')).data.sharing).toBe(true);
  configureQaScenario('empty');
  expect((await request('/friends/me')).data).toMatchObject({
    sharing: false, followingCount: 0, followerCount: 0,
  });
});

it('only lists and counts a run after its end request', async () => {
  configureQaScenario('empty');
  const startTimestamp = Date.parse('2026-12-12T03:00:00Z') / 1000;
  const { data: { id } } = await request('/running', 'post', { startTimestamp });
  const summary = () => request('/running/statistics', 'get', undefined, {
    timeZone: 'Asia/Seoul', statisticType: 'MONTHLY',
    startDateTime: '2026-11-30T15:00:00.000', endDateTime: '2026-12-31T14:59:59.999',
  });

  expect((await request('/running')).data.content).toEqual([]);
  expect((await summary()).data).toMatchObject({ runningCount: 0, chartData: [] });

  await request(`/running/${id}/end`, 'post', { distance: 132, durationSec: 108 });
  expect((await request('/running')).data.content).toMatchObject([{ id, distance: 132 }]);
  expect((await summary()).data).toMatchObject({ runningCount: 1, totalDistance: 132 });
});

it('uses UTC bounds and groups runs by the requested calendar day or month', async () => {
  configureQaScenario('empty');
  const addRun = async (at: string) => {
    const { data } = await request('/running', 'post', { startTimestamp: Date.parse(at) / 1000 });
    await request(`/running/${data.id}/end`, 'post', { distance: 1000, durationSec: 300 });
  };
  await addRun('2026-11-30T14:59:59Z');
  await addRun('2026-11-30T15:00:00Z');
  await addRun('2026-12-01T04:00:00Z');
  await addRun('2026-12-02T05:00:00Z');
  await addRun('2026-12-31T15:00:00Z');
  const range = {
    timeZone: 'Asia/Seoul',
    startDateTime: '2026-11-30T15:00:00.000',
    endDateTime: '2026-12-31T14:59:59.999',
  };
  const summary = (statisticType: string) =>
    request('/running/statistics', 'get', undefined, { ...range, statisticType });
  expect((await summary('MONTHLY')).data).toMatchObject({
    runningCount: 3, totalDistance: 3000,
    chartData: [
      { datetime: '2026-12-01', distance: 2000, durationSec: 600, paceSec: 0.3 },
      { datetime: '2026-12-02', distance: 1000 },
    ],
  });
  expect((await summary('YEARLY')).data.chartData).toMatchObject([
    { datetime: '2026-12-01', distance: 3000, durationSec: 900 },
  ]);
});

it.each([
  [false, 'develop', '1'], [true, 'production', '1'], [true, 'development', '1'], [true, 'local', undefined],
])('does not enable QA outside the explicit local development opt-in: %s %s %s', (dev, env, flag) => {
  expect(isUiQaEnabled(dev, env, flag)).toBe(false);
});

it('enables only local development and prevents a saved synthetic token from using the normal API', () => {
  expect(isUiQaEnabled(true, 'develop', '1')).toBe(true);
  expect(() => assertQaTokenIsLocal(false, qaTokens().accessToken)).toThrow('Local UI QA session');
  expect(() => assertQaTokenIsLocal(true, qaTokens().accessToken)).not.toThrow();
  expect(() => assertQaTokenIsLocal(false, 'real-session')).not.toThrow();
});

it('rejects an unhandled mutation instead of falling back to a real server', async () => {
  await expect(request('https://example.invalid/api/v1/unhandled', 'post', { value: 'synthetic' }))
    .rejects.toMatchObject({ response: { status: 501 } });
});

it('never sends a persisted fixture refresh token to a real server after QA is disabled', async () => {
  const fetchMock = jest.spyOn(global, 'fetch');
  try {
    await expect(SilentTokenRefreshService.getInstance().performSilentRefresh('ui-qa.local-only'))
      .rejects.toThrow('Local UI QA session');
    expect(fetchMock).not.toHaveBeenCalled();
  } finally { fetchMock.mockRestore(); }
});

it('blocks a fixture token restored while the request is awaiting token validation', async () => {
  const originalAdapter = apiClient.defaults.adapter;
  const originalToken = useAuthStore.getState().accessToken;
  const originalRevoked = useAuthStore.getState().tokensRevoked;
  const adapter = jest.fn(async (config: InternalAxiosRequestConfig) => ({ data: {}, status: 200, statusText: 'OK', headers: {}, config }));
  const validation = jest.spyOn(tokenRefreshInterceptor, 'validateAndRefreshIfNeeded').mockImplementation(async () => {
    useAuthStore.setState({ accessToken: qaTokens().accessToken });
  });
  apiClient.defaults.adapter = adapter;
  useAuthStore.setState({ accessToken: null, tokensRevoked: false });
  try {
    await expect(apiClient.get('/local-qa-isolation-probe')).rejects.toThrow('Local UI QA session');
    expect(adapter).not.toHaveBeenCalled();
  } finally {
    validation.mockRestore();
    if (originalAdapter === undefined) delete apiClient.defaults.adapter;
    else apiClient.defaults.adapter = originalAdapter;
    useAuthStore.setState({ accessToken: originalToken, tokensRevoked: originalRevoked });
  }
});

it.each(['Authorization', 'authorization'])('blocks explicit fixture credentials in the %s header', async header => {
  const originalAdapter = apiClient.defaults.adapter;
  const adapter = jest.fn(async (config: InternalAxiosRequestConfig) => ({ data: {}, status: 200, statusText: 'OK', headers: {}, config }));
  apiClient.defaults.adapter = adapter;
  try {
    await expect(apiClient.get('/local-qa-isolation-probe', {
      headers: { [header]: `Bearer ${qaTokens().accessToken}`, 'x-requires-auth': 'false' },
    })).rejects.toThrow('Local UI QA session');
    expect(adapter).not.toHaveBeenCalled();
  } finally {
    if (originalAdapter === undefined) delete apiClient.defaults.adapter;
    else apiClient.defaults.adapter = originalAdapter;
  }
});

it('resets local fixture mutations when switching scenarios', async () => {
  await request('/shoes', 'post', { brand: 'QA', model: 'Local shoe' });
  expect((await request('/shoes')).data).toHaveLength(9);
  configureQaScenario('empty');
  expect((await request('/shoes')).data).toEqual([]);
  expect((await request('/users/me')).data).toMatchObject({ haveRunningRecord: false, totalPoint: 0 });
  configureQaScenario('populated');
  expect((await request('/shoes')).data).toHaveLength(8);
});

it('provides a recoverable HTTP failure for the error state without blocking fixture login', async () => {
  configureQaScenario('error');
  expect((await request('/users/me')).data.id).toBe(900001);
  await expect(request('/league/current')).rejects.toMatchObject({ response: { status: 503 } });
  expect((await request('/league/current')).data).toMatchObject({ tierName: 'SILVER', totalParticipants: 12 });
});

it('uses the saved outfit in the league list and result and leaves a bot without an avatar', async () => {
  const before = (await request('/league/current')).data.participants;
  expect(before[0].avatar).not.toEqual(before[1].avatar);
  configureQaScenario('league-result');
  await request('/avatars/900001', 'put', { itemIds: [101, 201], hairColor: '#4169E1' });
  const after = (await request('/league/current')).data.participants;
  expect(after[2].avatar).toEqual({
    hairColor: '#4169E1',
    equippedItems: [
      { id: 101, name: 'New_Hair_01', itemTypeId: 1, unityFilePath: 'Assets/05.Resource/Hair/' },
      { id: 201, name: 'New_Cloth_01', itemTypeId: 2, unityFilePath: 'Assets/05.Resource/Cloth/' },
    ],
  });
  const result = (await request('/league/result')).data.participants;
  expect(result[2].avatar).toEqual(after[2].avatar);
  expect(result).toContainEqual(expect.objectContaining({ isBot: true, avatar: null }));
});

it('serves item filters and cursors and tracks local catalog progress after purchase', async () => {
  const filters = { itemTypeId: 1, language: 'ja', ownership: 'UNOWNED', sort: 'PRICE', direction: 'DESC', size: 1 };
  const first = (await request('/items', 'get', undefined, filters)).data;
  expect(first).toMatchObject({
    content: [{ id: 133, displayName: '太陽の翼ショート', tier: 'LEGENDARY', catalogNumber: 'HR33', point: 8000 }],
    cursor: 133,
    hasNext: true,
  });
  const next = (await request('/item-catalog/items', 'get', undefined, { ...filters, cursor: first.cursor })).data;
  expect(next).toMatchObject({ content: [{ id: 130, point: 4000 }], cursor: 130, hasNext: true });
  const before = (await request('/item-catalog/progress')).data;
  expect(before).toMatchObject({
    ownedCount: 8,
    totalCount: 86,
    byItemType: [{ ownedCount: 2, totalCount: 37 }, { ownedCount: 2, totalCount: 17 }, { ownedCount: 2, totalCount: 16 }, { ownedCount: 2, totalCount: 16 }],
  });
  await request('/user-items', 'post', { itemIds: [102] });
  const after = (await request('/item-catalog/progress')).data;
  expect(after).toMatchObject({
    ownedCount: 9,
    totalCount: 86,
    byItemType: [{ ownedCount: 3, totalCount: 37 }, { ownedCount: 2, totalCount: 17 }, { ownedCount: 2, totalCount: 16 }, { ownedCount: 2, totalCount: 16 }],
  });
  const shoes = (await request('/item-catalog/items', 'get', undefined, { itemTypeId: 4, size: 30 })).data;
  expect(shoes.content.map((item: {point:number}) => item.point)).toEqual([1000,0,500,500,500,500,500,500,1000,500,1000,500,4000,2000,1000,500]);
  const empty = (await request('/item-catalog/items', 'get', undefined, { ...filters, tier: 'EPIC', ownership: 'OWNED' })).data;
  expect(empty).toEqual({ content: [], cursor: null, hasNext: false });
});

it('sets the QA health reward cutoff only on first activation', async () => {
  const toggle = (healthImportEnabled: boolean) =>
    request('/users/configuration', 'patch', { healthImportEnabled });
  expect((await request('/users/configuration')).data.healthImportRewardCutoffTimestamp).toBeNull();
  const started = (await toggle(true)).data.healthImportRewardCutoffTimestamp;
  expect(started).toEqual(expect.any(Number));
  await toggle(false);
  const now = jest.spyOn(Date, 'now').mockReturnValue((started + 60) * 1000);
  try {
    expect((await toggle(true)).data.healthImportRewardCutoffTimestamp).toBe(started);
  } finally {
    now.mockRestore();
  }
});
