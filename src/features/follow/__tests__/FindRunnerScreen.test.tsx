import '~/test-utils/mocks/native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { Share } from 'react-native';
import { i18n } from '~/i18n';
import { apiClient } from '~/services/api/client';
import { UI } from '~/shared/styles';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { createUser } from '~/features/user/models/User';
import { useUserStore } from '~/stores/user/userStore';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { FindRunnerScreen } from '../screens/FindRunnerScreen';
import type { RunnerLookup } from '../models/Follow';

jest.mock('expo-clipboard', () => ({ getStringAsync: jest.fn(), setStringAsync: jest.fn() }));
jest.mock('~/services/api/client', () => ({
  apiClient: { post: jest.fn(), put: jest.fn() },
}));

const session = { generation: 11, userId: 7 };
const runner = { id: 83, nickname: '새벽다섯시', avatar: null, following: false };
const find = (code: string) => {
  fireEvent.changeText(screen.getByLabelText('친구 코드 10자리'), code);
  fireEvent.press(screen.getByRole('button', { name: '찾기' }));
};

function renderSheet(onFollowing = jest.fn()) {
  return renderWithProviders(
    <FindRunnerScreen
      session={session}
      ownCode="th7r2k9m4q"
      onClose={jest.fn()}
      onFollowing={onFollowing}
    />,
  );
}

beforeEach(async () => {
  jest.resetAllMocks();
  await i18n.changeLanguage('ko');
  useAuthStore.setState({ sessionGeneration: session.generation });
  useUserStore.setState({ currentUser: createUser({ id: session.userId, nickname: '나' }) });
});

it('puts search and follow before copying my code and restores the invite when cleared', async () => {
  jest.mocked(apiClient.post).mockResolvedValue({ data: runner });
  renderSheet();
  const input = screen.getByLabelText('친구 코드 10자리');
  const invite = () => screen.getByRole('button', { name: '초대 링크 보내기' });
  fireEvent.changeText(input, 'H7T32PY6WK');
  const firstAction = screen.getAllByRole('button', { name: /^(찾기|복사)$/ })[0]!;
  expect(firstAction).toHaveTextContent('찾기');
  expect(invite()).not.toHaveStyle({ backgroundColor: UI.accent });
  fireEvent.press(firstAction);
  expect(await screen.findByText(runner.nickname)).toBeVisible();
  expect(screen.getAllByRole('button', { name: /^(팔로우|복사)$/ })[0]).toHaveTextContent('팔로우');

  fireEvent.changeText(input, '');
  expect(invite()).toHaveStyle({ backgroundColor: UI.accent });
  expect(screen.queryByText(runner.nickname)).toBeNull();
});

it('requires an exact alphanumeric code, uses the pasted code, and follows the confirmed result once', async () => {
  const onFollowing = jest.fn();
  jest.mocked(Clipboard.getStringAsync).mockResolvedValue('h7t32\n py6wk ');
  jest.mocked(apiClient.post).mockResolvedValue({ data: runner });
  let complete!: (value: unknown) => void;
  jest.mocked(apiClient.put).mockReturnValue(
    new Promise((resolve) => {
      complete = resolve;
    }),
  );
  renderSheet(onFollowing);

  for (const invalid of ['H7T32PY6W', 'H7T32PY6WKX', 'H7T32-PY6W', 'H7T32PY6ß']) {
    fireEvent.changeText(screen.getByLabelText('친구 코드 10자리'), invalid);
    fireEvent(screen.getByLabelText('친구 코드 10자리'), 'submitEditing');
    expect(screen.queryByRole('button', { name: '찾기' })).toBeNull();
  }
  expect(apiClient.post).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole('button', { name: '붙여넣기' }));
  fireEvent.press(await screen.findByRole('button', { name: '찾기' }));
  expect(apiClient.post).toHaveBeenCalledWith(
    '/friends/lookup',
    { code: 'H7T32PY6WK' },
    expect.objectContaining({ sessionSnapshot: session }),
  );
  expect(await screen.findByText(runner.nickname)).toBeVisible();
  const action = screen.getByRole('button', { name: '팔로우' });
  act(() => {
    fireEvent.press(action);
    fireEvent.press(action);
  });
  expect(apiClient.put).toHaveBeenCalledTimes(1);
  expect(apiClient.put).toHaveBeenCalledWith(
    '/friends/following',
    { code: 'H7T32PY6WK' },
    { sessionSnapshot: session },
  );
  expect(onFollowing).not.toHaveBeenCalled();
  await act(async () => complete({ status: 200 }));
  expect(onFollowing).toHaveBeenCalledTimes(1);
});

it('copies the code without spaces and keeps the search result through clipboard failure and retry', async () => {
  jest.mocked(apiClient.post).mockResolvedValue({ data: { ...runner, following: true } });
  jest.mocked(Clipboard.setStringAsync).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  renderSheet();
  find('H7T32PY6WK');
  expect(await screen.findByText('TH7R2 K9M4Q')).toBeVisible();
  expect(await screen.findByText('팔로잉 중')).toBeVisible();
  expect(screen.getAllByText(/^(팔로잉 중|내 코드)$/)[0]).toHaveTextContent('팔로잉 중');
  fireEvent.press(screen.getByRole('button', { name: '복사' }));
  fireEvent.press(await screen.findByRole('button', { name: '복사 다시 시도' }));
  expect(await screen.findByRole('button', { name: '복사 완료' })).toBeVisible();
  expect(Clipboard.setStringAsync).toHaveBeenNthCalledWith(1, 'TH7R2K9M4Q');
  expect(Clipboard.setStringAsync).toHaveBeenNthCalledWith(2, 'TH7R2K9M4Q');
  expect(screen.getByText(runner.nickname)).toBeVisible();
  expect(screen.queryByRole('button', { name: '팔로우' })).toBeNull();
});

it.each([
  [400, 'CANNOT_FOLLOW_SELF', '내 코드는 팔로우할 수 없어요.'],
  [404, 'FRIEND_CODE_NOT_FOUND', '일치하는 친구 코드가 없어요.'],
  [404, undefined, '검색하지 못했어요. 연결 상태를 확인해 주세요.'],
  [500, 'SERVER_ERROR', '검색하지 못했어요. 연결 상태를 확인해 주세요.'],
])('distinguishes %i inside the open sheet', async (status, code, message) => {
  jest
    .mocked(apiClient.post)
    .mockRejectedValueOnce({ isAxiosError: true, response: { status, data: { code } } });
  jest.mocked(apiClient.post).mockResolvedValueOnce({ data: runner });
  renderSheet();
  find('H7T32PY6WK');
  expect(await screen.findByText(message)).toBeVisible();
  const labels = screen.getAllByText(/.+/);
  expect(labels.indexOf(screen.getByText(message))).toBeLessThan(
    labels.indexOf(screen.getByText('내 코드')),
  );
  expect(screen.queryByRole('button', { name: '팔로우' })).toBeNull();
  const retry = screen.queryByRole('button', { name: '다시 시도' });
  expect(Boolean(retry)).toBe(status === 500 || code === undefined);
  if (retry) {
    fireEvent.press(retry);
    expect(await screen.findByText(runner.nickname)).toBeVisible();
  }
});

it.each(['input', 'session'] as const)(
  'drops an old lookup after the %s changes',
  async (boundary) => {
    let resolvePrevious!: (value: { data: RunnerLookup }) => void;
    const late = new Promise<{ data: RunnerLookup }>((resolve) => {
      resolvePrevious = resolve;
    });
    jest.mocked(apiClient.post).mockReturnValueOnce(late);
    jest.mocked(apiClient.post).mockResolvedValueOnce({ data: { ...runner, nickname: '새 검색' } });
    renderSheet();
    find('H7T32PY6WK');
    if (boundary === 'input') {
      find('1234567890');
      expect(await screen.findByText('새 검색')).toBeVisible();
    } else {
      act(() => useAuthStore.setState({ sessionGeneration: session.generation + 1 }));
    }
    await act(async () => resolvePrevious({ data: runner }));
    await waitFor(() => expect(screen.queryByText(runner.nickname)).toBeNull());
  },
);

it('shares a separately issued token and never sends the friend code', async () => {
  const token = '0123456789abcdef'.repeat(2);
  jest.mocked(apiClient.post).mockResolvedValueOnce({ data: { token } });
  const share = jest.spyOn(Share, 'share').mockRejectedValue(new Error('unavailable'));
  renderSheet();
  fireEvent.press(screen.getByRole('button', { name: '초대 링크 보내기' }));
  expect(apiClient.post).toHaveBeenCalledWith('/friends/invitations', undefined, {
    sessionSnapshot: session,
  });
  await waitFor(() =>
    expect(share).toHaveBeenCalledWith({
      message: '달려라 태호군에서 같이 달려요!\nhttps://dev-api-run-taeho.com/i/' + token,
    }),
  );
});
