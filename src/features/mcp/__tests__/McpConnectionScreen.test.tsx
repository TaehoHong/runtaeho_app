import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import Constants from 'expo-constants';
import React from 'react';
import { Alert, Linking } from 'react-native';
import McpConnectionRoute from '@/user/mcp-connection';
import { apiClient } from '~/services/api/client';

let mockUserId: number;
let mockGeneration: number;
let mockRouteCode: string | string[] | undefined;
let mockExtraParam: Record<string, string>;

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { env: 'develop' }, scheme: 'runtaeho-dev' } },
}));
jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) =>
    require('react').createElement(require('react-native').Text, {}, href),
  useRouter: () => ({ back: jest.fn(), canGoBack: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({ code: mockRouteCode, ...mockExtraParam }),
  useFocusEffect: (effect: React.EffectCallback) => require('react').useEffect(effect, [effect]),
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('~/shared/components', () => ({ TopScreenSafeAreaView: require('react-native').View }));
jest.mock('~/features/auth/stores/authStore', () => ({
  useAuthStore: (select: (state: { sessionGeneration: number }) => unknown) =>
    select({ sessionGeneration: mockGeneration }),
  isSessionCurrent: (snapshot: { userId: number; generation: number }) =>
    snapshot.userId === mockUserId && snapshot.generation === mockGeneration,
}));
jest.mock('~/stores/user/userStore', () => ({
  useUserStore: (select: (state: { currentUser: { id: number } }) => unknown) =>
    select({ currentUser: { id: mockUserId } }),
}));
jest.mock('~/services/api/client', () => ({
  apiClient: { get: jest.fn(), post: jest.fn(), delete: jest.fn() },
}));

const code = '01234567';
let client: QueryClient;

function consentData() {
  return {
    request: 'a'.repeat(43),
    userCode: code,
    clientId: 'synthetic-ai',
    clientName: 'Synthetic AI',
    scope: 'runs:read',
    sources: ['LIVE', 'HEALTH'],
    resource: 'https://example.test/mcp',
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  };
}

function setup() {
  return render(<McpConnectionRoute />, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

beforeEach(() => {
  mockUserId = 7;
  mockGeneration = 2;
  mockRouteCode = undefined;
  mockExtraParam = {};
  Constants.expoConfig!.extra!.env = 'develop';
  Constants.expoConfig!.scheme = 'runtaeho-dev';
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  jest.mocked(apiClient.get).mockReset().mockResolvedValue({ data: [] });
  jest.mocked(apiClient.post).mockReset();
  jest.mocked(apiClient.delete).mockReset();
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

it.each([
  ['QR', '연결 허용', 'approve', '연결을 승인했어요.'],
  ['manual', '연결 거절', 'deny', '연결을 거절했어요.'],
] as const)(
  'requires an explicit decision after %s entry and returns to the PC instructions',
  async (entry, label, decision, result) => {
    if (entry === 'QR') mockRouteCode = code;
    const expected = consentData();
    jest.mocked(apiClient.post).mockResolvedValueOnce({ data: expected });
    jest
      .mocked(apiClient.post)
      .mockResolvedValueOnce({ data: { continueUrl: 'https://example.test/?secret' } });
    const open = jest.spyOn(Linking, 'openURL');
    const page = setup();

    const input = page.getByLabelText('8자리 연결 코드');
    if (entry === 'manual') fireEvent.changeText(input, code);
    else expect(input.props.value).toBe(code);
    expect(apiClient.post).not.toHaveBeenCalled();

    fireEvent.press(page.getByRole('button', { name: '요청 확인' }));
    expect(await page.findByText('Synthetic AI')).toBeTruthy();
    expect(page.getByText(code)).toBeTruthy();
    expect(page.getByText(/러닝 기록 요약, 구간, 비교, 추세/)).toBeTruthy();
    expect(page.getByText(/심박수, 케이던스, 연결 신발 ID/)).toBeTruthy();
    expect(page.queryByRole('button', { name: '연결 목록 새로고침' })).toBeNull();
    expect(page.queryByText(expected.request)).toBeNull();
    expect(apiClient.post).toHaveBeenCalledTimes(1);
    expect(apiClient.post).toHaveBeenCalledWith(
      '/mcp/authorization-requests/preview',
      { code },
      expect.any(Object),
    );

    fireEvent.press(page.getByRole('button', { name: label }));
    expect(await page.findByText(result)).toBeTruthy();
    expect(page.getByRole('button', { name: '연결 목록 새로고침' })).toBeTruthy();
    expect(
      page.getByText('요청을 시작한 PC 브라우저로 돌아가 연결 결과를 확인해 주세요.'),
    ).toBeTruthy();
    expect(apiClient.post).toHaveBeenLastCalledWith(
      '/mcp/authorization-requests',
      { request: expected.request, decision },
      expect.any(Object),
    );
    expect(open).not.toHaveBeenCalled();
  },
);

it.each([
  ['develop', 'runtaeho-dev'],
  ['production', 'app'],
] as const)(
  'updates the %s connection list after PC completion and waits for revoke confirmation',
  async (env, scheme) => {
    Constants.expoConfig!.extra!.env = env;
    Constants.expoConfig!.scheme = scheme;
    if (env === 'production') {
      mockRouteCode = code;
      jest
        .mocked(apiClient.post)
        .mockResolvedValueOnce({ data: consentData() })
        .mockResolvedValueOnce({ data: { continueUrl: 'https://example.test/' } });
    }
    const { clientId, clientName, scope, sources, expiresAt } = consentData();
    const connections = [
      { clientId, clientName, scope, sources, expiresAt, connectedAt: new Date().toISOString() },
    ];
    const page = setup();
    if (env === 'production') {
      fireEvent.press(page.getByRole('button', { name: '요청 확인' }));
      fireEvent.press(await page.findByRole('button', { name: '연결 허용' }));
    }
    expect(await page.findByText('연결된 AI 서비스가 없어요.')).toBeTruthy();

    jest.mocked(apiClient.get).mockResolvedValue({ data: connections });
    fireEvent.press(page.getByRole('button', { name: '연결 목록 새로고침' }));
    const revoke = await page.findByRole('button', { name: 'Synthetic AI 연결 해제' });

    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    fireEvent.press(revoke);
    expect(apiClient.delete).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith(
      '연결 해제 확인',
      expect.stringContaining(clientName),
      expect.any(Array),
    );
    jest.mocked(apiClient.delete).mockResolvedValue({});
    jest.mocked(apiClient.get).mockResolvedValue({ data: [] });
    act(() =>
      alert.mock.calls[0]?.[2]?.find((button) => button.style === 'destructive')?.onPress?.(),
    );

    await waitFor(() =>
      expect(apiClient.delete).toHaveBeenCalledWith('/mcp/connections/synthetic-ai', {
        sessionSnapshot: { generation: 2, userId: 7 },
      }),
    );
    expect(await page.findByText('연결된 AI 서비스가 없어요.')).toBeTruthy();
  },
);

it('clears the visible preview when the app switches members', async () => {
  mockRouteCode = code;
  jest.mocked(apiClient.post).mockResolvedValueOnce({ data: consentData() });
  const page = setup();
  fireEvent.press(page.getByRole('button', { name: '요청 확인' }));
  expect(await page.findByText('Synthetic AI')).toBeTruthy();

  mockUserId = 8;
  mockGeneration = 3;
  page.rerender(<McpConnectionRoute />);

  expect(page.queryByText('Synthetic AI')).toBeNull();
  expect(page.queryByRole('button', { name: '연결 허용' })).toBeNull();
  expect(page.getByLabelText('8자리 연결 코드').props.value).toBe('');
  expect(apiClient.post).toHaveBeenCalledTimes(1);
  await waitFor(() =>
    expect(apiClient.get).toHaveBeenLastCalledWith(
      '/mcp/connections',
      expect.objectContaining({ sessionSnapshot: { generation: 3, userId: 8 } }),
    ),
  );
});

it('requires explicit consent in the production QR route without numeric entry', async () => {
  Constants.expoConfig!.extra!.env = 'production';
  Constants.expoConfig!.scheme = 'app';
  mockRouteCode = code;
  const expected = consentData();
  jest.mocked(apiClient.post).mockResolvedValueOnce({ data: expected });
  jest
    .mocked(apiClient.post)
    .mockResolvedValueOnce({ data: { continueUrl: 'https://example.test/' } });
  const page = setup();

  expect(page.queryByLabelText('8자리 연결 코드')).toBeNull();
  expect(apiClient.post).not.toHaveBeenCalled();
  expect(apiClient.get).not.toHaveBeenCalled();
  fireEvent.press(page.getByRole('button', { name: '요청 확인' }));
  expect(await page.findByText('Synthetic AI')).toBeTruthy();
  expect(page.getByText(code)).toBeTruthy();
  expect(page.queryByText(/읽을 수 있는 기록 출처|앱 러닝|내가 직접 시작한 요청/)).toBeNull();
  expect(page.queryByText('연결된 AI 서비스')).toBeNull();
  expect(apiClient.post).toHaveBeenCalledTimes(1);

  fireEvent.press(page.getByRole('button', { name: '연결 허용' }));
  expect(await page.findByText('연결을 승인했어요.')).toBeTruthy();
  expect(page.queryByRole('button', { name: '다른 코드 입력' })).toBeNull();
  expect(page.getByRole('button', { name: '연결 목록 새로고침' })).toBeTruthy();
  expect(apiClient.post).toHaveBeenLastCalledWith(
    '/mcp/authorization-requests',
    { request: expected.request, decision: 'approve' },
    expect.any(Object),
  );
});

it('keeps production connection management closed when the server rejects the QR code', async () => {
  Constants.expoConfig!.extra!.env = 'production';
  Constants.expoConfig!.scheme = 'app';
  mockRouteCode = code;
  jest
    .mocked(apiClient.post)
    .mockRejectedValueOnce({ isAxiosError: true, response: { status: 404 } });
  const page = setup();

  fireEvent.press(page.getByRole('button', { name: '요청 확인' }));

  expect(
    await page.findByText('요청을 확인하지 못했어요. PC에 표시된 QR을 다시 스캔해 주세요.'),
  ).toBeTruthy();
  expect(page.queryByRole('button', { name: '연결 허용' })).toBeNull();
  expect(page.queryByRole('button', { name: '연결 목록 새로고침' })).toBeNull();
  expect(apiClient.get).not.toHaveBeenCalled();
});

it('keeps both decisions available after a failed save without exposing management', async () => {
  mockRouteCode = code;
  jest
    .mocked(apiClient.post)
    .mockResolvedValueOnce({ data: consentData() })
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ data: {} });
  const page = setup();
  fireEvent.press(page.getByRole('button', { name: '요청 확인' }));
  fireEvent.press(await page.findByRole('button', { name: '연결 허용' }));
  expect(await page.findByRole('alert')).toHaveTextContent(/선택을 저장하지 못했어요/);
  expect(page.getByRole('button', { name: '연결 허용' })).toBeEnabled();
  expect(page.queryByRole('button', { name: '연결 목록 새로고침' })).toBeNull();
  fireEvent.press(page.getByRole('button', { name: '연결 거절' }));
  expect(await page.findByText('연결을 거절했어요.')).toBeTruthy();
  expect(page.getByRole('button', { name: '연결 목록 새로고침' })).toBeTruthy();
});

it.each([
  ['without a code', undefined, {}],
  ['with a malformed code', '1234', {}],
  ['with repeated codes', ['01234567', '87654321'], {}],
  ['with additional parameters', '01234567', { request: 'untrusted' }],
] as const)(
  'redirects a production route %s before making any request',
  (_condition, routeCode, extra) => {
    Constants.expoConfig!.extra!.env = 'production';
    Constants.expoConfig!.scheme = 'app';
    mockRouteCode =
      typeof routeCode === 'string' || routeCode === undefined ? routeCode : [...routeCode];
    mockExtraParam = extra;
    const page = setup();

    expect(page.getByText('/user/settings')).toBeTruthy();
    expect(page.queryByLabelText('8자리 연결 코드')).toBeNull();
    expect(apiClient.get).not.toHaveBeenCalled();
    expect(apiClient.post).not.toHaveBeenCalled();
  },
);

it('redirects a production manifest with a development scheme before making any request', () => {
  Constants.expoConfig!.extra!.env = 'production';
  mockRouteCode = code;
  const page = setup();

  expect(page.getByText('/user/settings')).toBeTruthy();
  expect(page.queryByLabelText('8자리 연결 코드')).toBeNull();
  expect(apiClient.get).not.toHaveBeenCalled();
  expect(apiClient.post).not.toHaveBeenCalled();
});

it('shows a five-minute retry message when preview attempts are rate-limited', async () => {
  mockRouteCode = code;
  jest
    .mocked(apiClient.post)
    .mockRejectedValueOnce({ isAxiosError: true, response: { status: 429 } });
  const page = setup();

  fireEvent.press(page.getByRole('button', { name: '요청 확인' }));

  expect(
    await page.findByText('연결 코드를 너무 많이 확인했어요. 5분 뒤에 다시 시도해 주세요.'),
  ).toBeTruthy();
  expect(page.queryByRole('button', { name: '연결 허용' })).toBeNull();
});
