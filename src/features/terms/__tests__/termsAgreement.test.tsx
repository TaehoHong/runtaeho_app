import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { transformSync } from '@babel/core';
import { readFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { Alert } from 'react-native';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { i18n } from '~/i18n';
import { TermType, type AssignedTerms } from '../models/types';
import { termsApiService } from '../api/termsApi';
import { useTermsStore } from '../stores/termsStore';
import { TermsAgreementScreen } from '../screens/termsAgreement/TermsAgreementScreen';

jest.mock('../api/termsApi', () => ({
  termsApiService: { getAssignedTerms: jest.fn(), agreeToTerms: jest.fn() },
}));
jest.mock('~/features/auth/hooks/useAuth', () => ({
  useAuth: () => ({ completeLogin: mockCompleteLogin }),
}));
jest.mock('~/services/TokenRefreshInterceptor', () => ({
  tokenRefreshInterceptor: { refreshAfterConsent: () => mockRefresh() },
}));
jest.mock('../components/TermsWebContent', () => ({
  TermsWebContent: () => null,
}));

const mockCompleteLogin = jest.fn();
const mockRefresh = jest.fn();
const getAssignedTerms = jest.mocked(termsApiService.getAssignedTerms);
const agreeToTerms = jest.mocked(termsApiService.agreeToTerms);
const assigned: AssignedTerms = {
  snapshot: 'assigned',
  terms: [TermType.LOCATION, TermType.SERVICE, TermType.PRIVATE].map((type, index) => ({
    id: index + 20,
    type,
    isRequired: true,
    isAgreed: false,
    link: `https://example.com/${type}`,
  })),
};
const newVersion: AssignedTerms = {
  ...assigned,
  snapshot: 'replacement',
  terms: assigned.terms.map((term) => ({ ...term, id: term.id + 30 })),
};

function deferred<T>() {
  let finish!: (value: T) => void;
  const promise = new Promise<T>((resolve) => {
    finish = resolve;
  });
  return { promise, finish };
}

beforeEach(async () => {
  await i18n.changeLanguage('ko');
  useTermsStore.getState().reset();
  getAssignedTerms.mockReset();
  agreeToTerms.mockReset();
  mockRefresh.mockResolvedValue({ accessToken: 'access', refreshToken: 'refresh' });
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('updates the compiled submit button when only the checked IDs change', async () => {
  const filename = resolve(__dirname, '../screens/termsAgreement/TermsAgreementScreen.tsx');
  const compiled = transformSync(readFileSync(filename, 'utf8'), {
    filename,
    babelrc: false,
    configFile: false,
    parserOpts: { plugins: ['typescript', 'jsx'] },
    plugins: ['babel-plugin-react-compiler'],
  })!.code!;
  expect(compiled).toContain('react/compiler-runtime');
  const executable = transformSync(compiled, {
    filename,
    babelrc: false,
    configFile: false,
    presets: ['babel-preset-expo'],
  })!.code!;
  const sourceRequire = (id: string) =>
    require(id.startsWith('.') ? resolve(dirname(filename), id) : id);
  const module = { exports: {} as { TermsAgreementScreen: typeof TermsAgreementScreen } };
  new Function('require', 'module', 'exports', executable)(sourceRequire, module, module.exports);
  const CompiledScreen = module.exports.TermsAgreementScreen;

  getAssignedTerms.mockResolvedValueOnce(assigned);
  render(<CompiledScreen />);
  const submit = await screen.findByRole('button', { name: '동의하고 시작하기' });
  expect(submit).toBeDisabled();
  fireEvent.press(screen.getByRole('checkbox', { name: '전체 동의' }));
  expect(submit).toBeEnabled();
  fireEvent.press(screen.getByRole('checkbox', { name: '(필수) 서비스 이용약관' }));
  expect(submit).toBeDisabled();
});

it('submits the visible document IDs and exposes separate translated checkbox and detail controls', async () => {
  getAssignedTerms.mockResolvedValueOnce(assigned);
  render(<TermsAgreementScreen />);

  const overall = await screen.findByRole('checkbox', { name: '전체 동의', checked: false });
  const submit = screen.getByRole('button', { name: '동의하고 시작하기', disabled: true });
  fireEvent.press(submit);
  expect(agreeToTerms).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole('button', { name: '서비스 이용약관 자세히 보기' }));
  expect(screen.getByRole('button', { name: '닫기' })).toBeTruthy();
  expect(
    screen.getByRole('checkbox', { name: '(필수) 서비스 이용약관', checked: false }),
  ).toBeTruthy();

  await act(() => i18n.changeLanguage('ja'));
  expect(screen.getByRole('button', { name: '閉じる' })).toBeTruthy();
  expect(screen.getAllByText('サービス利用規約').length).toBeGreaterThan(0);
  fireEvent.press(screen.getByRole('button', { name: '閉じる' }));

  await act(() => i18n.changeLanguage('ko'));
  fireEvent.press(overall);
  await act(async () =>
    fireEvent.press(screen.getByRole('button', { name: '동의하고 시작하기', disabled: false })),
  );
  expect(agreeToTerms).toHaveBeenCalledWith(
    {
      snapshot: assigned.snapshot,
      requests: [
        { termId: 21, isAgreed: true },
        { termId: 22, isAgreed: true },
        { termId: 20, isAgreed: true },
      ],
    },
    expect.anything(),
  );
  expect(mockCompleteLogin).toHaveBeenCalledWith('access', 'refresh');
});

it.each([
  ['missing snapshot', { ...assigned, snapshot: '' }],
  [
    'missing saved agreement state',
    {
      ...assigned,
      terms: assigned.terms.map((term) => ({ ...term, isAgreed: undefined })),
    } as unknown as AssignedTerms,
  ],
  ['missing type', { ...assigned, terms: assigned.terms.slice(1) }],
  [
    'old and new version of one type',
    { ...assigned, terms: [...newVersion.terms.slice(0, 1), ...assigned.terms] },
  ],
  ['duplicate IDs', { ...assigned, terms: assigned.terms.map((term) => ({ ...term, id: 9 })) }],
])('fails closed with %s', async (_label, response) => {
  getAssignedTerms.mockResolvedValueOnce(response);
  render(<TermsAgreementScreen />);
  expect(await screen.findByText('약관을 불러올 수 없습니다.')).toBeTruthy();
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(agreeToTerms).not.toHaveBeenCalled();
});

it('invalidates previously displayed checkbox actions when a new request wins', async () => {
  const { fetchTermsContent, getAgreementRequest, setAllAgreements } = useTermsStore.getState();
  getAssignedTerms.mockResolvedValueOnce(assigned);
  await fetchTermsContent();
  const displayed = useTermsStore.getState().termsData!;
  setAllAgreements(displayed, true);

  const old = deferred<AssignedTerms>();
  getAssignedTerms.mockReturnValueOnce(old.promise).mockResolvedValueOnce(newVersion);
  const oldFetch = fetchTermsContent();
  await fetchTermsContent();
  old.finish(assigned);
  await oldFetch;

  const current = useTermsStore.getState().termsData!;
  expect(current.snapshot).toBe(newVersion.snapshot);
  setAllAgreements(displayed, true);
  expect(getAgreementRequest(displayed)).toBeNull();
  expect(getAgreementRequest(current)).toBeNull();
});

it.each(['reset', 'session'] as const)('discards responses from before %s', async (action) => {
  const pending = deferred<AssignedTerms>();
  getAssignedTerms.mockReturnValueOnce(pending.promise);
  const fetch = useTermsStore.getState().fetchTermsContent();
  if (action === 'reset') useTermsStore.getState().reset();
  else useAuthStore.getState().invalidateSession();
  pending.finish(assigned);
  await fetch;
  expect(useTermsStore.getState()).toMatchObject({
    termsData: null,
    isLoading: false,
    error: null,
  });
});

it('reloads a 409 and requires a fresh selection for the new version', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  getAssignedTerms.mockResolvedValueOnce(assigned).mockResolvedValueOnce(newVersion);
  agreeToTerms.mockRejectedValueOnce({
    isAxiosError: true,
    response: { status: 409, data: { code: 'TERM_AGREEMENT_CHANGED' } },
  });
  render(<TermsAgreementScreen />);
  fireEvent.press(await screen.findByRole('checkbox', { name: '전체 동의' }));
  fireEvent.press(screen.getByRole('button', { name: '동의하고 시작하기' }));

  await waitFor(() => expect(getAssignedTerms).toHaveBeenCalledTimes(2));
  expect(await screen.findByRole('checkbox', { name: '전체 동의', checked: false })).toBeTruthy();
  expect(screen.getByRole('button', { name: '동의하고 시작하기', disabled: true })).toBeTruthy();
  expect(mockRefresh).not.toHaveBeenCalled();
});

it('ignores repeat submit and a PATCH response after session replacement', async () => {
  const patch = deferred<void>();
  getAssignedTerms.mockResolvedValue(assigned);
  agreeToTerms.mockReturnValueOnce(patch.promise);
  render(<TermsAgreementScreen />);
  fireEvent.press(await screen.findByRole('checkbox', { name: '전체 동의' }));
  const submit = screen.getByRole('button', { name: '동의하고 시작하기' });
  act(() => {
    fireEvent.press(submit);
    fireEvent.press(submit);
  });
  expect(agreeToTerms).toHaveBeenCalledTimes(1);
  await act(async () => {
    useAuthStore.getState().invalidateSession();
    patch.finish();
  });
  expect(mockRefresh).not.toHaveBeenCalled();
});

it('finishes login if token refresh moves the current session away from the screen', async () => {
  const refresh = deferred<{ accessToken: string; refreshToken: string }>();
  mockRefresh.mockReturnValueOnce(refresh.promise);
  getAssignedTerms.mockResolvedValueOnce(assigned);
  const view = render(<TermsAgreementScreen />);
  fireEvent.press(await screen.findByRole('checkbox', { name: '전체 동의' }));
  fireEvent.press(screen.getByRole('button', { name: '동의하고 시작하기' }));
  await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));

  view.unmount();
  await act(async () => refresh.finish({ accessToken: 'access', refreshToken: 'refresh' }));
  expect(mockCompleteLogin).toHaveBeenCalledWith('access', 'refresh');
});

it('submits the visible optional document with false when the required documents are selected', async () => {
  getAssignedTerms.mockResolvedValueOnce({
    ...assigned,
    terms: assigned.terms.map((term) => ({
      ...term,
      isRequired: term.type !== TermType.LOCATION,
    })),
  });
  render(<TermsAgreementScreen />);
  fireEvent.press(await screen.findByRole('checkbox', { name: '(필수) 서비스 이용약관' }));
  fireEvent.press(screen.getByRole('checkbox', { name: '(필수) 개인정보 처리방침' }));
  expect(
    screen.getByRole('checkbox', { name: '위치기반서비스 이용약관', checked: false }),
  ).toBeTruthy();
  await act(async () =>
    fireEvent.press(
      screen.getByRole('button', {
        name: '동의하고 시작하기',
        disabled: false,
      }),
    ),
  );
  expect(agreeToTerms).toHaveBeenCalledWith(
    {
      snapshot: assigned.snapshot,
      requests: [
        { termId: 21, isAgreed: true },
        { termId: 22, isAgreed: true },
        { termId: 20, isAgreed: false },
      ],
    },
    expect.anything(),
  );
});

const withOptionalTerm = {
  ...assigned,
  terms: assigned.terms.map((term) => ({ ...term, isRequired: term.type !== TermType.LOCATION })),
};
const savedOptionalTerm = {
  ...withOptionalTerm,
  terms: withOptionalTerm.terms.map((term) => ({
    ...term,
    isAgreed: term.type === TermType.LOCATION,
  })),
};

it('keeps saved consent checked when the editable documents are toggled as a group', async () => {
  getAssignedTerms.mockResolvedValueOnce(savedOptionalTerm);
  render(<TermsAgreementScreen />);
  const optional = await screen.findByRole('checkbox', {
    name: '위치기반서비스 이용약관',
    checked: true,
    disabled: true,
  });
  fireEvent.press(optional);
  fireEvent.press(screen.getByRole('checkbox', { name: '전체 동의', checked: 'mixed' }));
  fireEvent.press(screen.getByRole('checkbox', { name: '전체 동의', checked: true }));
  expect(screen.getByRole('checkbox', { name: '전체 동의', checked: 'mixed' })).toBeTruthy();
  expect(
    screen.getByRole('checkbox', {
      name: '위치기반서비스 이용약관',
      checked: true,
      disabled: true,
    }),
  ).toBeTruthy();
  expect(
    screen.getByRole('checkbox', {
      name: '(필수) 서비스 이용약관',
      checked: false,
      disabled: false,
    }),
  ).toBeTruthy();
});

it('reconciles a lost PATCH response before allowing another consent edit', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  const committed = {
    ...withOptionalTerm,
    terms: withOptionalTerm.terms.map((term) => ({ ...term, isAgreed: true })),
  };
  getAssignedTerms.mockResolvedValueOnce(withOptionalTerm).mockResolvedValueOnce(committed);
  agreeToTerms.mockRejectedValueOnce(new Error('lost response'));
  render(<TermsAgreementScreen />);
  fireEvent.press(await screen.findByRole('checkbox', { name: '전체 동의' }));
  fireEvent.press(screen.getByRole('button', { name: '동의하고 시작하기' }));
  const optional = await screen.findByRole('checkbox', {
    name: '위치기반서비스 이용약관',
    checked: true,
    disabled: true,
  });
  fireEvent.press(optional);
  expect(
    screen.getByRole('checkbox', { name: '전체 동의', checked: true, disabled: true }),
  ).toBeTruthy();
  expect(getAssignedTerms).toHaveBeenCalledTimes(2);
  expect(agreeToTerms).toHaveBeenCalledTimes(1);
  expect(mockRefresh).not.toHaveBeenCalled();
});

it('reloads an agreement-state conflict and includes the newly saved optional document as true', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  getAssignedTerms.mockResolvedValueOnce(withOptionalTerm).mockResolvedValueOnce(savedOptionalTerm);
  agreeToTerms.mockRejectedValueOnce({
    isAxiosError: true,
    response: { status: 409, data: { code: 'TERM_AGREEMENT_STATE_CHANGED' } },
  });
  render(<TermsAgreementScreen />);
  fireEvent.press(await screen.findByRole('checkbox', { name: '(필수) 서비스 이용약관' }));
  fireEvent.press(screen.getByRole('checkbox', { name: '(필수) 개인정보 처리방침' }));
  fireEvent.press(screen.getByRole('button', { name: '동의하고 시작하기' }));
  expect(
    await screen.findByRole('checkbox', {
      name: '위치기반서비스 이용약관',
      checked: true,
      disabled: true,
    }),
  ).toBeTruthy();
  expect(Alert.alert).toHaveBeenCalledWith(
    '약관 동의 상태 변경',
    '저장된 약관 동의 상태가 변경되었습니다. 다시 확인해주세요.',
  );
  fireEvent.press(screen.getByRole('checkbox', { name: '전체 동의', checked: 'mixed' }));
  await act(async () => fireEvent.press(screen.getByRole('button', { name: '동의하고 시작하기' })));
  expect(agreeToTerms).toHaveBeenLastCalledWith(
    expect.objectContaining({ requests: expect.arrayContaining([{ termId: 20, isAgreed: true }]) }),
    expect.anything(),
  );
});

it('shows an unavailable assignment error without an automatic update cycle', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  getAssignedTerms.mockResolvedValue(assigned);
  agreeToTerms.mockRejectedValueOnce({
    isAxiosError: true,
    response: { status: 409, data: { code: 'TERM_AGREEMENT_UNAVAILABLE' } },
  });
  render(<TermsAgreementScreen />);
  fireEvent.press(await screen.findByRole('checkbox', { name: '전체 동의' }));
  fireEvent.press(screen.getByRole('button', { name: '동의하고 시작하기' }));
  expect(await screen.findByText('현재 약관에 동의할 수 없습니다.')).toBeTruthy();
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(getAssignedTerms).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('checkbox')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: '다시 시도' }));
  expect(await screen.findByRole('checkbox', { name: '전체 동의' })).toBeTruthy();
  expect(getAssignedTerms).toHaveBeenCalledTimes(2);
  expect(agreeToTerms).toHaveBeenCalledTimes(1);
});

it('retries only login after a saved agreement and failed token refresh, even after remount', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  getAssignedTerms.mockResolvedValueOnce(withOptionalTerm);
  mockRefresh.mockRejectedValueOnce(new Error('refresh failed'));
  const view = render(<TermsAgreementScreen />);
  fireEvent.press(await screen.findByRole('checkbox', { name: '전체 동의' }));
  fireEvent.press(screen.getByRole('button', { name: '동의하고 시작하기' }));
  expect(await screen.findByRole('button', { name: '로그인 다시 시도' })).toBeTruthy();
  view.unmount();

  render(<TermsAgreementScreen />);
  expect(
    screen.getByRole('checkbox', {
      name: '위치기반서비스 이용약관',
      checked: true,
      disabled: true,
    }),
  ).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByRole('button', { name: '로그인 다시 시도' })));
  expect(getAssignedTerms).toHaveBeenCalledTimes(1);
  expect(agreeToTerms).toHaveBeenCalledTimes(1);
  expect(mockRefresh).toHaveBeenCalledTimes(2);
  expect(mockCompleteLogin).toHaveBeenCalledTimes(1);
});
