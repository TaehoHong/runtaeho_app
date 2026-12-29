import React from 'react';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { RUNNING_STORAGE_KEYS } from '~/features/running/services/runningQueueStorage';
import { Alert } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { UI, menuLabelStyle } from '~/shared/styles';
import { SettingsScreen } from '~/features/user/screens/SettingsScreen';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { i18n } from '~/i18n';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { createUser } from '~/features/user/models/User';
import { apiClient } from '~/services/api/client';
import { useUserStore } from '~/stores/user/userStore';
import { routerMock } from '~/test-utils/mocks/native';

const mockLogout = jest.fn();
const mockWithdraw = jest.fn();
const mockPrivacyOptions = jest.fn();
const mockSaveLanguage = jest.fn();
let mockLanguagePending = false;
let mockFocused = true;
const mockSnapshot = { generation: 1, userId: 7 };
jest.mock('expo-router/react-navigation', () => ({ useIsFocused: () => mockFocused }));
jest.mock('expo-router', () => ({
  useRouter: () => require('~/test-utils/mocks/native').routerMock,
  useFocusEffect: (effect: () => void) =>
    require('react').useEffect(() => (mockFocused ? effect() : undefined), [effect, mockFocused]),
}));
jest.mock('~/features/auth/stores/authStore', () => ({
  ...jest.requireActual('~/features/auth/stores/authStore'),
  getSessionSnapshot: () => ({ ...mockSnapshot }),
  isSessionCurrent: (snapshot: typeof mockSnapshot) =>
    snapshot.generation === mockSnapshot.generation && snapshot.userId === mockSnapshot.userId,
}));

jest.mock('~/features/auth/hooks/useAuth', () => ({
  useAuth: () => ({
    logout: mockLogout,
  }),
}));

jest.mock('../hooks/useLanguageSettings', () => ({
  useLanguageSettings: () => ({ isPending: mockLanguagePending, mutateAsync: mockSaveLanguage }),
}));

jest.mock('~/features/ads/AdsProvider', () => ({
  useAds: () => ({ privacyRequired: true, showPrivacyOptions: mockPrivacyOptions }),
}));

jest.mock('~/features/user/api/userApi', () => ({
  userService: {
    withdraw: (...args: unknown[]) => mockWithdraw(...args),
  },
}));

describe('SettingsView', () => {
  let alertSpy: jest.SpyInstance;

  beforeEach(async () => {
    await i18n.changeLanguage('ko');
    jest.clearAllMocks();
    mockLanguagePending = false;
    mockFocused = true;
    mockSnapshot.generation = 1;
    mockSnapshot.userId = 7;
    useAuthStore.setState({ sessionGeneration: mockSnapshot.generation });
    useUserStore.setState({
      currentUser: createUser({ id: mockSnapshot.userId, nickname: '설정 QA' }),
    });
    jest.spyOn(apiClient, 'get').mockResolvedValue({
      data: { code: '0123456789', sharing: false, followingCount: 2, followerCount: 1 },
    });
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockLogout.mockResolvedValue(undefined);
    mockWithdraw.mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    ['develop', 'runtaeho-dev'],
    ['production', 'app'],
    ['develop', 'app'],
  ] as const)('hides AI connections in settings for %s with scheme %s', (env, scheme) => {
    const manifest = jest.replaceProperty(Constants, 'expoConfig', {
      name: 'RunTaeho',
      slug: 'runtaeho',
      extra: { env },
      scheme,
    });
    try {
      renderWithProviders(<SettingsScreen />);
      expect(screen.queryByText('AI 서비스 연결')).toBeNull();
    } finally {
      manifest.restore();
    }
  });

  it.each([
    ['ko', ['일반 설정', '권한 및 공유', '지원 및 정보', '계정']],
    ['ja', ['一般設定', '権限と共有', 'サポートと情報', 'アカウント']],
  ] as const)('shows the four settings sections in order in %s', async (language, titles) => {
    await i18n.changeLanguage(language);
    renderWithProviders(<SettingsScreen />);
    expect(screen.getAllByRole('header').map((heading) => heading.props.children)).toEqual(titles);
  });

  it('keeps sharing off until confirmation, then allows immediate opt-out without another confirmation', async () => {
    const update = jest.spyOn(apiClient, 'put').mockResolvedValue({ status: 200 });
    renderWithProviders(<SettingsScreen />);
    const sharing = () => screen.getByRole('switch', { name: '팔로워에게 주간 거리 공유' });
    await waitFor(() => expect(sharing()).toBeEnabled());
    expect(sharing()).toHaveProp('value', false);
    fireEvent(sharing(), 'change', { nativeEvent: { value: true } });
    expect(screen.getByText('팔로워에게 이번 주 전체 거리만 공개돼요.')).toBeVisible();
    fireEvent.press(screen.getByRole('button', { name: '취소' }));
    expect(update).not.toHaveBeenCalled();
    fireEvent(sharing(), 'change', { nativeEvent: { value: true } });
    const confirm = screen.getByRole('button', { name: '공유 켜기' });
    act(() => {
      fireEvent.press(confirm);
      fireEvent.press(confirm);
    });
    await waitFor(() => expect(sharing()).toHaveProp('value', true));
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(
      '/friends/sharing',
      { sharing: true },
      { sessionSnapshot: mockSnapshot },
    );
    fireEvent(sharing(), 'change', { nativeEvent: { value: false } });
    await waitFor(() => expect(sharing()).toHaveProp('value', false));
    expect(screen.queryByText('내 주간 거리를 공유할까요?')).toBeNull();
    expect(update).toHaveBeenLastCalledWith(
      '/friends/sharing',
      { sharing: false },
      { sessionSnapshot: mockSnapshot },
    );
  });

  it.each([true, false])(
    'reconciles a lost sharing response after the server saved %s',
    async (next) => {
      let sharing = !next;
      jest.mocked(apiClient.get).mockImplementation(async () => ({
        data: { code: '0123456789', sharing, followingCount: 2, followerCount: 1 },
      }));
      const update = jest.spyOn(apiClient, 'put').mockImplementation(async () => {
        sharing = next;
        throw new Error('response lost');
      });
      renderWithProviders(<SettingsScreen />);
      const toggle = () => screen.getByRole('switch', { name: '팔로워에게 주간 거리 공유' });
      await waitFor(() => expect(toggle()).toBeEnabled());
      fireEvent(toggle(), 'change', { nativeEvent: { value: next } });
      if (next) fireEvent.press(screen.getByRole('button', { name: '공유 켜기' }));
      await waitFor(() => expect(toggle()).toHaveProp('value', next));
      expect(screen.queryByText('내 주간 거리를 공유할까요?')).toBeNull();
      expect(update).toHaveBeenCalledTimes(1);
    },
  );

  it('does not show OFF when both the write response and status check are lost', async () => {
    const update = jest.spyOn(apiClient, 'put').mockRejectedValue(new Error('timeout'));
    renderWithProviders(<SettingsScreen />);
    const toggle = () => screen.getByRole('switch', { name: '팔로워에게 주간 거리 공유' });
    await waitFor(() => expect(toggle()).toBeEnabled());
    jest
      .mocked(apiClient.get)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({
        data: { code: '0123456789', sharing: true, followingCount: 2, followerCount: 1 },
      });
    fireEvent(toggle(), 'change', { nativeEvent: { value: true } });
    fireEvent.press(screen.getByRole('button', { name: '공유 켜기' }));
    const retry = await screen.findByRole('button', { name: '다시 시도' });
    expect(screen.queryByRole('switch')).toBeNull();
    fireEvent.press(retry);
    await waitFor(() => expect(toggle()).toHaveProp('value', true));
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('leaves failed opt-in private and allows retry in the same confirmation', async () => {
    const update = jest
      .spyOn(apiClient, 'put')
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ status: 200 });
    renderWithProviders(<SettingsScreen />);
    const sharing = () => screen.getByRole('switch', { name: '팔로워에게 주간 거리 공유' });
    await waitFor(() => expect(sharing()).toBeEnabled());
    fireEvent(sharing(), 'change', { nativeEvent: { value: true } });
    fireEvent.press(screen.getByRole('button', { name: '공유 켜기' }));
    expect(
      await screen.findByText('공유 설정을 저장하지 못했어요. 다시 시도해 주세요.'),
    ).toBeVisible();
    expect(sharing()).toHaveProp('value', false);
    fireEvent.press(screen.getByRole('button', { name: '공유 켜기' }));
    await waitFor(() => expect(sharing()).toHaveProp('value', true));
    expect(update).toHaveBeenCalledTimes(2);
  });

  it('opens the privacy options once on a repeated press and reports a current failure', async () => {
    let fail!: (error: Error) => void;
    mockPrivacyOptions.mockReturnValueOnce(
      new Promise<void>((_, reject) => {
        fail = reject;
      }),
    );
    renderWithProviders(<SettingsScreen />);
    const entry = screen.getByText('광고 개인정보 설정');

    act(() => {
      fireEvent.press(entry);
      fireEvent.press(entry);
    });
    expect(mockPrivacyOptions).toHaveBeenCalledTimes(1);
    await act(async () => {
      fail(new Error('form unavailable'));
    });
    expect(alertSpy).toHaveBeenCalledWith(
      '광고 개인정보 설정',
      '설정을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.',
    );
  });

  it.each(['blur', 'new session'] as const)(
    'ignores a privacy form failure after %s',
    async (boundary) => {
      let fail!: (error: Error) => void;
      mockPrivacyOptions.mockReturnValueOnce(
        new Promise<void>((_, reject) => {
          fail = reject;
        }),
      );
      const view = renderWithProviders(<SettingsScreen />);
      fireEvent.press(screen.getByText('광고 개인정보 설정'));
      if (boundary === 'blur') {
        mockFocused = false;
        view.rerender(<SettingsScreen />);
      } else {
        mockSnapshot.generation += 1;
      }
      await act(async () => {
        fail(new Error('form unavailable'));
      });
      expect(alertSpy).not.toHaveBeenCalled();
    },
  );

  it('aligns the saving message with language options and separates it from cancel', () => {
    mockLanguagePending = true;
    renderWithProviders(<SettingsScreen />);
    fireEvent.press(screen.getByTestId('settings-language-menu'));
    expect(screen.getByTestId('settings-language-ja')).toHaveStyle({ paddingHorizontal: UI.space });
    expect(screen.getByRole('alert')).toHaveStyle({
      fontSize: menuLabelStyle.fontSize,
      color: menuLabelStyle.color,
      paddingHorizontal: UI.space,
      marginBottom: UI.space,
    });
  });

  it('exposes the language radio selection and ignores a prior session failure', async () => {
    let fail!: (error: Error) => void;
    mockSaveLanguage.mockReturnValueOnce(
      new Promise((_, reject) => {
        fail = reject;
      }),
    );
    renderWithProviders(<SettingsScreen />);
    expect(screen.getByRole('button', { name: '뒤로 가기' })).toBeTruthy();
    fireEvent.press(screen.getByTestId('settings-language-menu'));
    expect(screen.getByRole('radio', { name: '기기 설정 따르기', checked: true })).toBeTruthy();
    fireEvent.press(screen.getByRole('radio', { name: '日本語', checked: false }));
    mockSnapshot.generation += 1;
    await act(async () => fail(new Error('stale session')));
    expect(mockSaveLanguage).toHaveBeenCalledWith({
      language: 'ja',
      snapshot: { generation: 1, userId: 7 },
    });
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('USER-SET-001 logs out and leaves navigation to AuthProvider', async () => {
    renderWithProviders(<SettingsScreen />);

    fireEvent.press(screen.getByTestId('settings-logout-menu'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('settings-logout-confirm'));
    });
    expect(mockLogout).toHaveBeenCalledTimes(1);
    expect(mockLogout).toHaveBeenCalledWith();
    expect(routerMock.replace).not.toHaveBeenCalled();
  });

  it('navigates to customer service and permission settings menus', () => {
    renderWithProviders(<SettingsScreen />);

    fireEvent.press(screen.getByText('고객센터'));
    fireEvent.press(screen.getByText('권한 설정'));

    expect(routerMock.push).toHaveBeenCalledWith('/user/customer-service');
    expect(routerMock.push).toHaveBeenCalledWith('/user/permission-settings');
  });

  it('opens app information from settings', () => {
    renderWithProviders(<SettingsScreen />);

    fireEvent.press(screen.getByRole('button', { name: '앱 정보' }));

    expect(routerMock.push).toHaveBeenCalledWith('/user/app-info');
  });

  it('closes logout modal when cancel is pressed', async () => {
    renderWithProviders(<SettingsScreen />);

    fireEvent.press(screen.getByTestId('settings-logout-menu'));
    fireEvent.press(screen.getByText('취소'));

    await waitFor(() => {
      expect(screen.queryByTestId('settings-logout-confirm')).toBeNull();
    });
    expect(mockLogout).not.toHaveBeenCalled();
  });

  it('USER-SET-002 shows alert when logout fails', async () => {
    mockLogout.mockRejectedValue(new Error('logout-failed'));
    renderWithProviders(<SettingsScreen />);

    fireEvent.press(screen.getByTestId('settings-logout-menu'));
    fireEvent.press(screen.getByTestId('settings-logout-confirm'));

    await waitFor(() => {
      expect(Alert.alert).toHaveBeenCalledWith('로그아웃 실패', expect.any(String), [
        { text: '확인', style: 'default' },
      ]);
    });
    expect(routerMock.replace).not.toHaveBeenCalledWith('/auth/login');
  });

  it('USER-SET-003 performs withdraw flow and delegates logout routing to AuthProvider', async () => {
    renderWithProviders(<SettingsScreen />);

    fireEvent.press(screen.getByText('회원 탈퇴'));
    fireEvent.press(screen.getByText('탈퇴하기'));

    await waitFor(() => {
      expect(mockWithdraw).toHaveBeenCalledTimes(1);
      expect(mockLogout).toHaveBeenCalledTimes(1);
      expect(mockLogout).toHaveBeenCalledWith({ withdrawnUserId: 7 });
    });
  });

  it('keeps the session and runs on an Apple release failure and allows retry', async () => {
    const queue = RUNNING_STORAGE_KEYS.PENDING_UPLOADS;
    await AsyncStorage.setItem(queue, JSON.stringify([{ ownerUserId: 7 }]));
    mockWithdraw.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 503, data: { code: 'APPLE_TOKEN_REVOCATION_FAILED' } },
    });
    renderWithProviders(<SettingsScreen />);
    fireEvent.press(screen.getByText('회원 탈퇴'));
    await act(async () => {
      fireEvent.press(screen.getByText('탈퇴하기'));
    });
    expect(alertSpy).toHaveBeenCalledWith(
      '회원 탈퇴 실패',
      'Apple 계정 연결을 해제하지 못해 탈퇴가 완료되지 않았습니다. 잠시 후 다시 탈퇴해주세요.',
      expect.any(Array),
    );
    expect(mockLogout).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(queue)).toBe(JSON.stringify([{ ownerUserId: 7 }]));
    fireEvent.press(screen.getByText('회원 탈퇴'));
    await act(async () => {
      fireEvent.press(screen.getByText('탈퇴하기'));
    });
    expect(mockLogout).toHaveBeenCalledWith({ withdrawnUserId: 7 });
  });

  it('shows alert when withdraw fails', async () => {
    mockWithdraw.mockRejectedValue(new Error('withdraw-failed'));
    renderWithProviders(<SettingsScreen />);

    fireEvent.press(screen.getByText('회원 탈퇴'));
    fireEvent.press(screen.getByText('탈퇴하기'));

    await waitFor(() => {
      expect(Alert.alert).toHaveBeenCalledWith('회원 탈퇴 실패', expect.any(String), [
        { text: '확인', style: 'default' },
      ]);
    });
    expect(mockLogout).not.toHaveBeenCalled();
  });

  it('closes withdraw modal on cancel without API calls', async () => {
    renderWithProviders(<SettingsScreen />);

    fireEvent.press(screen.getByText('회원 탈퇴'));
    fireEvent.press(screen.getByText('취소'));

    await waitFor(() => {
      expect(screen.queryByText('탈퇴하기')).toBeNull();
    });
    expect(mockWithdraw).not.toHaveBeenCalled();
    expect(mockLogout).not.toHaveBeenCalled();
  });

  it('a late withdrawal cleans only the original owner and keeps the replacement session', async () => {
    const queue = RUNNING_STORAGE_KEYS.PENDING_UPLOADS;
    await AsyncStorage.setItem('@healthSyncDeferred:v1:android:7', 'A');
    await AsyncStorage.setItem('@healthSyncDeferred:v1:android:8', 'B');
    const retained = [{ ownerUserId: 8 }, { legacy: true }];
    await AsyncStorage.setItem(queue, JSON.stringify([{ ownerUserId: 7 }, ...retained]));
    let finish!: () => void;
    mockWithdraw.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    renderWithProviders(<SettingsScreen />);
    fireEvent.press(screen.getByText('회원 탈퇴'));
    fireEvent.press(screen.getByText('탈퇴하기'));
    fireEvent.press(screen.getByText('취소'));
    // A logs out and B signs in while the DELETE response is pending.
    mockSnapshot.generation = 3;
    mockSnapshot.userId = 8;
    await act(async () => {
      finish();
    });
    expect(mockLogout).not.toHaveBeenCalled();
    expect(routerMock.replace).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(queue)).toBe(JSON.stringify(retained));
    expect(await AsyncStorage.getItem('@healthSyncDeferred:v1:android:7')).toBeNull();
    expect(await AsyncStorage.getItem('@healthSyncDeferred:v1:android:8')).toBe('B');
  });
});
