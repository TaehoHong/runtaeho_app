import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { Alert } from 'react-native';
import { i18n } from '~/i18n';
import { AppInfoScreen } from '../screens/AppInfoScreen';

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('expo-linking', () => ({ canOpenURL: jest.fn(), openURL: jest.fn() }));
jest.mock('~/features/auth/stores/authStore', () => ({
  getSessionSnapshot: () => ({ generation: mockGeneration, userId: 7 }),
  isSessionCurrent: ({ generation }: { generation: number }) => generation === mockGeneration,
}));

let mockGeneration = 1;
const canOpen = jest.mocked(Linking.canOpenURL);
const copy = jest.mocked(Clipboard.setStringAsync);

beforeEach(async () => {
  mockGeneration = 1;
  await i18n.changeLanguage('ko');
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

it.each(['unmount', 'new session'] as const)(
  'ignores a late mail capability result after %s',
  async (boundary) => {
    let finish!: (value: boolean) => void;
    canOpen.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const view = render(<AppInfoScreen />);
    fireEvent.press(screen.getByRole('button', { name: /^문의하기/ }));
    if (boundary === 'unmount') view.unmount();
    else mockGeneration += 1;
    await act(async () => finish(true));
    expect(Linking.openURL).not.toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
  },
);

it('ignores the old fallback copy action after leaving its screen', async () => {
  canOpen.mockResolvedValueOnce(false);
  const view = render(<AppInfoScreen />);
  await act(async () => fireEvent.press(screen.getByRole('button', { name: /^문의하기/ })));
  const action = jest.mocked(Alert.alert).mock.lastCall?.[2]?.[0];
  expect(action?.text).toBe('이메일 복사');
  view.unmount();
  await act(async () => action?.onPress?.());
  expect(copy).not.toHaveBeenCalled();
});

it('reports a rejected clipboard write in the language active when it fails', async () => {
  let fail!: (error: Error) => void;
  canOpen.mockResolvedValueOnce(false);
  copy.mockReturnValueOnce(
    new Promise((_, reject) => {
      fail = reject;
    }),
  );
  render(<AppInfoScreen />);
  await act(async () => fireEvent.press(screen.getByRole('button', { name: /^문의하기/ })));
  const action = jest.mocked(Alert.alert).mock.lastCall?.[2]?.[0];
  act(() => {
    void action?.onPress?.();
  });
  await act(async () => {
    await i18n.changeLanguage('ja');
  });
  await act(async () => fail(new Error('clipboard unavailable')));
  expect(copy).toHaveBeenCalledWith('support@runtaeho.com');
  expect(Alert.alert).toHaveBeenLastCalledWith(
    'エラー',
    'メールアドレスをコピーできませんでした。',
  );
});
