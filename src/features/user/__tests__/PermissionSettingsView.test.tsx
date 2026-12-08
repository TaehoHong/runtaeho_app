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
  expect(await screen.findByText('활성화')).toBeOnTheScreen();
  expect(screen.queryByText('비활성화')).toBeNull();
  expect(screen.getByText('Apple 건강 연동')).toBeOnTheScreen();
  expect(
    screen.getByText('Apple 건강에 저장된 러닝 기록을 가져와 기록과 통계에 표시합니다.'),
  ).toBeOnTheScreen();
});

it('uses the first toggle session across a single native request and sync', async () => {
  const permission = deferred<HealthPermissionStatus>();
  requestPermissions.mockReturnValueOnce(permission.promise);
  getConfiguration.mockResolvedValueOnce(configuration).mockResolvedValue(enabledConfiguration);
  const session = getSessionSnapshot();
  renderWithProviders(<PermissionSettingsScreen />);
  const setting = await readySwitch();

  act(() => {
    fireEvent(setting, 'valueChange', true);
    fireEvent(setting, 'valueChange', true);
  });
  await waitFor(() => expect(requestPermissions).toHaveBeenCalledTimes(1));
  expect(setHealthImportEnabled).toHaveBeenCalledTimes(1);
  expect(setHealthImportEnabled).toHaveBeenCalledWith(true, session);

  await act(async () => permission.resolve('granted'));
  expect(sync).toHaveBeenCalledWith(session);
  expect(screen.getByTestId('health-import-enabled-switch').props.value).toBe(true);
});

it('does not open a native request when the save completes in a new session', async () => {
  const save = deferred<typeof enabledConfiguration>();
  setHealthImportEnabled.mockReturnValueOnce(save.promise);
  renderWithProviders(<PermissionSettingsScreen />);
  fireEvent(await readySwitch(), 'valueChange', true);

  act(() => {
    useAuthStore.getState().invalidateSession();
  });
  await act(async () => save.resolve(enabledConfiguration));

  expect((await readySwitch()).props.value).toBe(false);
  expect(requestPermissions).not.toHaveBeenCalled();
  expect(sync).not.toHaveBeenCalled();
  expect(Alert.alert).not.toHaveBeenCalled();
});

it.each(['session replacement', 'blur'] as const)(
  'drops deferred native permission completion after %s',
  async (condition) => {
    const permission = deferred<HealthPermissionStatus>();
    requestPermissions.mockReturnValueOnce(permission.promise);
    const view = renderWithProviders(<PermissionSettingsScreen />);
    fireEvent(await readySwitch(), 'valueChange', true);
    await waitFor(() => expect(requestPermissions).toHaveBeenCalledTimes(1));

    if (condition === 'session replacement') {
      act(() => {
        useAuthStore.getState().invalidateSession();
      });
    } else {
      mockFocused = false;
      view.rerender(<PermissionSettingsScreen />);
    }
    await act(async () => permission.resolve('granted'));

    expect(Alert.alert).not.toHaveBeenCalled();
    expect(sync).not.toHaveBeenCalled();
  },
);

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
  expect((await readySwitch()).props.value).toBe(false);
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
