import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert, AppState, Platform, type AppStateStatus } from 'react-native';
import { getSessionSnapshot, useAuthStore } from '~/features/auth/stores/authStore';
import { healthImportBridge } from '~/features/healthImport/native/HealthImportBridge';
import { healthImportService } from '~/features/healthImport/services/healthImportService';
import type { HealthPermissionStatus } from '~/features/healthImport/models/HealthImport';
import { i18n } from '~/i18n';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { PermissionSettingsScreen } from '~/features/user/screens/permissionSettings/PermissionSettingsScreen';

let mockFocused = true;
let appStateListener: ((state: AppStateStatus) => void) | undefined;
const mockCheckPermissions = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn() }),
  useFocusEffect: (effect: React.EffectCallback) => {
    const focused = mockFocused;
    require('react').useEffect(() => (focused ? effect() : undefined), [focused, effect]);
  },
}));
jest.mock('~/services/PermissionManager', () => ({
  ...jest.requireActual('~/services/PermissionManager'),
  permissionManager: {
    checkRequiredPermissions: () => mockCheckPermissions(),
  },
}));
jest.mock('~/features/healthImport/services/healthImportService', () => ({
  ...jest.requireActual('~/features/healthImport/services/healthImportService'),
  healthImportService: {
    getConfiguration: jest.fn(),
    setHealthImportEnabled: jest.fn(),
    sync: jest.fn(),
  },
}));
jest.mock('~/features/healthImport/native/HealthImportBridge', () => ({
  healthImportBridge: {
    isAvailable: jest.fn(),
    getPermissionStatus: jest.fn(),
    requestPermissions: jest.fn(),
    openHealthSettings: jest.fn(),
  },
}));

const getConfiguration = jest.mocked(healthImportService.getConfiguration);
const setHealthImportEnabled = jest.mocked(healthImportService.setHealthImportEnabled);
const sync = jest.mocked(healthImportService.sync);
const isAvailable = jest.mocked(healthImportBridge.isAvailable);
const getPermissionStatus = jest.mocked(healthImportBridge.getPermissionStatus);
const requestPermissions = jest.mocked(healthImportBridge.requestPermissions);
const configuration = {
  userId: 7,
  healthImportLastSyncedTimestamp: null,
  language: 'ko',
  healthImportEnabled: false,
} as const;
const enabledConfiguration = { ...configuration, healthImportEnabled: true };

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function readySwitch() {
  return waitFor(() => {
    const setting = screen.getByTestId('health-import-enabled-switch');
    expect(setting).not.toBeDisabled();
    return setting;
  });
}

beforeEach(() => {
  mockFocused = true;
  jest.clearAllMocks();
  appStateListener = undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appStateListener = listener;
    return {
      remove: () => {
        if (appStateListener === listener) appStateListener = undefined;
      },
    };
  });
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  getConfiguration.mockResolvedValue(configuration);
  setHealthImportEnabled.mockResolvedValue(enabledConfiguration);
  sync.mockResolvedValue({
    importedCount: 0,
    duplicateCount: 0,
    personalOnlyCount: 0,
    awardedPoint: 0,
  });
  isAvailable.mockResolvedValue(true);
  getPermissionStatus.mockResolvedValue('granted');
  requestPermissions.mockResolvedValue('granted');
  mockCheckPermissions.mockResolvedValue({
    location: true,
    motion: true,
    canStartRunning: true,
    hasAllPermissions: true,
  });
});

afterEach(async () => {
  jest.restoreAllMocks();
  await i18n.changeLanguage('ko');
});

it('shows location as enabled with only while-in-use permission', async () => {
  renderWithProviders(<PermissionSettingsScreen />);
  expect(await screen.findAllByText('활성화')).toHaveLength(2);
  expect(screen.queryByText('비활성화')).toBeNull();
  expect(screen.getByText('Apple 건강 연동')).toBeOnTheScreen();
  expect(screen.queryByText(/러닝 기록을 가져와 기록과 통계에 표시합니다/)).toBeNull();
});

async function openHealthPrompt() {
  const setting = await readySwitch();
  expect(requestPermissions).not.toHaveBeenCalled();
  fireEvent(setting, 'valueChange', true);
  expect(setHealthImportEnabled).not.toHaveBeenCalled();
  if (Platform.OS === 'android') {
    const next = await screen.findByText('계속');
    expect(requestPermissions).not.toHaveBeenCalled();
    fireEvent.press(next);
  } else {
    expect(screen.queryByText('계속')).toBeNull();
  }
  await waitFor(() => expect(requestPermissions).toHaveBeenCalledTimes(1));
}

it.each(['denied', 'partial', 'unavailable'] as const)(
  'keeps Android import off after %s',
  async (status) => {
    jest.replaceProperty(Platform, 'OS', 'android');
    requestPermissions.mockResolvedValue(status);
    renderWithProviders(<PermissionSettingsScreen />);
    await openHealthPrompt();
    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    expect(setHealthImportEnabled).not.toHaveBeenCalled();
    expect(sync).not.toHaveBeenCalled();
    expect((await readySwitch()).props.accessibilityState.checked).toBe(false);
  },
);

it('enables and syncs Android only after the system grants access', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const permission = deferred<HealthPermissionStatus>();
  requestPermissions.mockReturnValueOnce(permission.promise);
  getConfiguration.mockResolvedValueOnce(configuration).mockResolvedValue(enabledConfiguration);
  const session = getSessionSnapshot();
  renderWithProviders(<PermissionSettingsScreen />);
  await openHealthPrompt();
  expect(setHealthImportEnabled).not.toHaveBeenCalled();
  await act(async () => permission.resolve('granted'));
  expect(setHealthImportEnabled).toHaveBeenCalledTimes(1);
  expect(setHealthImportEnabled).toHaveBeenCalledWith(true, session);
  expect(sync).toHaveBeenCalledWith(session);
  expect((await readySwitch()).props.accessibilityState.checked).toBe(true);
});

it('waits for the iOS system prompt and lets the user dismiss the app dialog without importing', async () => {
  const permission = deferred<HealthPermissionStatus>();
  requestPermissions.mockReturnValueOnce(permission.promise);
  renderWithProviders(<PermissionSettingsScreen />);
  await openHealthPrompt();
  expect(screen.queryByText('러닝 기록을 가져올까요?')).toBeNull();

  await act(async () => permission.resolve('notDetermined'));
  const title = await screen.findByRole('header', { name: '러닝 기록을 가져올까요?' });
  fireEvent(title, 'accessibilityEscape');
  expect(screen.queryByText('가져오기 켜기')).toBeNull();
  expect((await readySwitch()).props.accessibilityState.checked).toBe(false);
  expect(setHealthImportEnabled).not.toHaveBeenCalled();
  expect(sync).not.toHaveBeenCalled();
});

it.each(['cancel', 'confirm', 'session replacement', 'blur'] as const)(
  'requires a separate iOS opt-in for the requesting account after system return (%s)',
  async (choice) => {
    requestPermissions.mockResolvedValue('notDetermined');
    const view = renderWithProviders(<PermissionSettingsScreen />);
    await openHealthPrompt();
    expect(setHealthImportEnabled).not.toHaveBeenCalled();
    const confirm = await screen.findByRole('button', { name: '가져오기 켜기' });
    if (choice === 'cancel') fireEvent.press(screen.getByRole('button', { name: '취소' }));
    if (choice === 'session replacement')
      act(() => {
        useAuthStore.getState().invalidateSession();
      });
    if (choice === 'blur') {
      mockFocused = false;
      view.rerender(<PermissionSettingsScreen />);
    }
    if (choice === 'confirm') {
      getConfiguration.mockResolvedValue(enabledConfiguration);
      fireEvent.press(confirm);
      await waitFor(() => expect(sync).toHaveBeenCalledTimes(1));
      expect(setHealthImportEnabled).toHaveBeenCalledTimes(1);
      expect(setHealthImportEnabled).toHaveBeenCalledWith(true, getSessionSnapshot());
    } else {
      expect(screen.queryByText('가져오기 켜기')).toBeNull();
      expect(setHealthImportEnabled).not.toHaveBeenCalled();
      expect(sync).not.toHaveBeenCalled();
    }
  },
);

it('does not enable a new session after a delayed Android grant', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const permission = deferred<HealthPermissionStatus>();
  requestPermissions.mockReturnValueOnce(permission.promise);
  renderWithProviders(<PermissionSettingsScreen />);
  await openHealthPrompt();
  act(() => {
    useAuthStore.getState().invalidateSession();
  });
  await act(async () => permission.resolve('granted'));
  expect(setHealthImportEnabled).not.toHaveBeenCalled();
  expect(sync).not.toHaveBeenCalled();
});

it.each(['session replacement', 'blur'] as const)(
  'does not start sync if saving completed after %s',
  async (change) => {
    const saved = deferred<typeof enabledConfiguration>();
    setHealthImportEnabled.mockReturnValueOnce(saved.promise);
    requestPermissions.mockResolvedValue('notDetermined');
    const view = renderWithProviders(<PermissionSettingsScreen />);
    await openHealthPrompt();
    fireEvent.press(await screen.findByRole('button', { name: '가져오기 켜기' }));
    await waitFor(() => expect(setHealthImportEnabled).toHaveBeenCalledTimes(1));
    if (change === 'blur') {
      mockFocused = false;
      view.rerender(<PermissionSettingsScreen />);
    } else {
      act(() => {
        useAuthStore.getState().invalidateSession();
      });
    }
    await act(async () => saved.resolve(enabledConfiguration));
    expect(sync).not.toHaveBeenCalled();
  },
);

it('keeps iOS off if the system request fails', async () => {
  requestPermissions.mockRejectedValueOnce(new Error('unavailable'));
  renderWithProviders(<PermissionSettingsScreen />);
  await openHealthPrompt();
  await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
  expect(screen.queryByText('가져오기 켜기')).toBeNull();
  expect(setHealthImportEnabled).not.toHaveBeenCalled();
  expect(sync).not.toHaveBeenCalled();
});

it('omits the physical activity row before Android 10', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.spyOn(Platform, 'Version', 'get').mockReturnValue(28);
  renderWithProviders(<PermissionSettingsScreen />);
  await readySwitch();
  expect(screen.queryByRole('button', { name: '신체 활동' })).toBeNull();
});

it('turns off import without requesting access', async () => {
  getConfiguration.mockResolvedValueOnce(enabledConfiguration);
  setHealthImportEnabled.mockResolvedValueOnce(configuration);
  renderWithProviders(<PermissionSettingsScreen />);
  fireEvent(await readySwitch(), 'valueChange', false);
  await waitFor(() =>
    expect(setHealthImportEnabled).toHaveBeenCalledWith(false, getSessionSnapshot()),
  );
  expect(requestPermissions).not.toHaveBeenCalled();
  expect(sync).not.toHaveBeenCalled();
});

it('distinguishes approximate location and missing physical activity on Android', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.spyOn(Platform, 'Version', 'get').mockReturnValue(36);
  mockCheckPermissions.mockResolvedValue({
    location: false,
    motion: false,
    needsPreciseLocation: true,
  });
  renderWithProviders(<PermissionSettingsScreen />);
  expect(await screen.findByText('대략적 위치')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: '신체 활동' })).toBeOnTheScreen();
  expect(screen.getByText('비활성화')).toBeOnTheScreen();
});

it('keeps the newer foreground permission read when the initial read finishes last', async () => {
  const older = deferred<typeof configuration>();
  getConfiguration.mockReturnValueOnce(older.promise).mockResolvedValue(enabledConfiguration);
  renderWithProviders(<PermissionSettingsScreen />);
  await waitFor(() => expect(getConfiguration).toHaveBeenCalledTimes(1));

  act(() => {
    appStateListener?.('active');
  });
  await waitFor(() =>
    expect(screen.getByTestId('health-import-enabled-switch').props.value).toBe(true),
  );
  await act(async () => older.resolve(configuration));

  expect(screen.getByTestId('health-import-enabled-switch').props.value).toBe(true);
});

it('distinguishes a failed setting read from off and recovers with retry', async () => {
  getConfiguration.mockRejectedValueOnce(new Error('offline'));
  renderWithProviders(<PermissionSettingsScreen />);

  expect(await screen.findByText('조회 실패')).toBeOnTheScreen();
  expect(screen.queryByTestId('health-import-enabled-switch')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: '다시 시도' }));
  expect((await readySwitch()).props.accessibilityState.checked).toBe(false);
});

it('shows Android native read failure separately from a denied permission', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  getPermissionStatus
    .mockRejectedValueOnce(new Error('native lookup failed'))
    .mockResolvedValue('denied');
  renderWithProviders(<PermissionSettingsScreen />);

  expect(await screen.findByText('조회 실패')).toBeOnTheScreen();
  expect((await readySwitch()).props.accessibilityState.checked).toBe(false);
  fireEvent.press(screen.getByRole('button', { name: '다시 시도' }));

  expect(await screen.findByText('권한 필요')).toBeOnTheScreen();
  expect(screen.queryByText('조회 실패')).toBeNull();
});

it('updates visible and accessible permission labels when the language changes', async () => {
  renderWithProviders(<PermissionSettingsScreen />);
  await readySwitch();
  expect(screen.getByRole('button', { name: '뒤로 가기' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: '접근 권한' })).toBeOnTheScreen();

  await act(async () => {
    await i18n.changeLanguage('ja');
  });
  expect(screen.getByText('Appleヘルスケア連携')).toBeOnTheScreen();
  expect(screen.getByLabelText('ランニング記録の取り込み')).toBeOnTheScreen();
});
