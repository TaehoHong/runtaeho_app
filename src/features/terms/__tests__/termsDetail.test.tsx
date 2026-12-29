import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { i18n } from '~/i18n';
import { TermType } from '../models/types';
import { TermsDetailScreen } from '../screens/TermsDetailScreen';

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ back: mockBack }),
  useNavigation: () => ({ getState: () => mockStack }),
}));
jest.mock('../queries/useTermCatalog', () => ({
  useTermCatalog: () => mockCatalog,
}));
jest.mock('react-native-webview', () => ({
  WebView: (props: unknown) => {
    mockWebView(props);
    return null;
  },
}));

const catalogUrl = 'https://documents.example/legal/service';
const mockWebView = jest.fn();
const mockBack = jest.fn();
let mockStack: { index: number; routes: { name: string }[] };
const mockCatalog = {
  data: { terms: [{ id: 1, link: catalogUrl, type: TermType.SERVICE, isRequired: true }] },
  isPending: false,
};
const mockParams: { url?: string | string[]; title?: string } = {};

beforeEach(async () => {
  mockStack = { index: 0, routes: [{ name: 'terms-detail' }] };
  await i18n.changeLanguage('ko');
});

it.each([
  ['another HTTPS origin', 'https://outside.example/legal/service'],
  ['another path at the expected origin', 'https://documents.example/legal/unregistered'],
  ['insecure scheme', 'http://documents.example/legal/service'],
  ['duplicate parameters', [catalogUrl, catalogUrl]],
])('does not open a direct route for %s', (_reason, url) => {
  mockParams.url = url;
  render(<TermsDetailScreen />);
  expect(screen.getByText('페이지를 불러올 수 없습니다.')).toBeTruthy();
  expect(mockWebView).not.toHaveBeenCalled();
});

it('does not promise a return to the list when another screen precedes a deep link', () => {
  mockStack = { index: 1, routes: [{ name: 'app-info' }, { name: 'terms-detail' }] };
  mockParams.url = catalogUrl;
  render(<TermsDetailScreen />);
  act(() => mockWebView.mock.lastCall![0].onError());
  expect(screen.getByText('페이지를 불러올 수 없습니다.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: '약관 목록으로' })).toBeNull();
});

it.each([
  ['onError', { description: 'offline' }],
  ['onHttpError', { statusCode: 404 }],
  ['onHttpError', { statusCode: 500 }],
] as const)('returns to the preceding terms list after %s %j', (event, nativeEvent) => {
  mockStack = { index: 1, routes: [{ name: 'terms-list' }, { name: 'terms-detail' }] };
  mockParams.url = catalogUrl;
  render(<TermsDetailScreen />);
  expect(screen.queryByRole('button', { name: '약관 목록으로' })).toBeNull();
  act(() => mockWebView.mock.lastCall![0][event]?.({ nativeEvent }));
  fireEvent.press(screen.getByRole('button', { name: '약관 목록으로' }));
  expect(mockBack).toHaveBeenCalledTimes(1);
});

it('opens the exact catalog URL and uses its translated title', async () => {
  mockParams.url = catalogUrl;
  mockParams.title = 'Untrusted route title';
  render(<TermsDetailScreen />);
  expect(mockWebView).toHaveBeenCalledWith(
    expect.objectContaining({ source: { uri: catalogUrl } }),
  );
  expect(screen.getByText('서비스 이용약관')).toBeTruthy();
  expect(screen.queryByText('Untrusted route title')).toBeNull();
  await act(async () => {
    await i18n.changeLanguage('ja');
  });
  expect(screen.getByText('サービス利用規約')).toBeTruthy();
  expect(screen.getByRole('button', { name: '戻る' })).toBeTruthy();
});

it.each([
  'https://documents.example.attacker.example/redirect',
  'https://documents.example@outside.example/redirect',
  'https://documents.example:444/redirect',
  'http://documents.example/redirect',
  'javascript:alert(1)',
  'intent://documents.example/redirect',
])('allows same-origin HTTPS navigation and rejects %s', (url) => {
  mockParams.url = catalogUrl;
  render(<TermsDetailScreen />);
  const { onShouldStartLoadWithRequest, originWhitelist } = mockWebView.mock.lastCall![0];
  expect(originWhitelist).toEqual(['*']);
  expect(
    onShouldStartLoadWithRequest({ url: 'https://documents.example/legal/service?active=1' }),
  ).toBe(true);
  act(() => expect(onShouldStartLoadWithRequest({ url })).toBe(false));
  expect(screen.getByText('페이지를 불러올 수 없습니다.')).toBeTruthy();
});
