import * as Location from 'expo-location';
import { Pedometer } from 'expo-sensors';
import { Platform } from 'react-native';
import { permissionManager } from '~/services/PermissionManager';

jest.mock('expo-location', () => ({
  PermissionStatus: { GRANTED: 'granted', DENIED: 'denied' },
  getForegroundPermissionsAsync: jest.fn(),
  getBackgroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  requestBackgroundPermissionsAsync: jest.fn(),
}));

jest.mock('expo-sensors', () => ({
  Pedometer: {
    getPermissionsAsync: jest.fn(),
    requestPermissionsAsync: jest.fn(),
  },
}));

const locationMock = jest.mocked(Location);
const pedometerMock = jest.mocked(Pedometer);
const granted = {
  status: Location.PermissionStatus.GRANTED,
  granted: true,
  canAskAgain: true,
  expires: 'never',
} as const;
const denied = { ...granted, status: Location.PermissionStatus.DENIED, granted: false } as const;

describe('While-in-use permissions', () => {
  const originalPlatform = Platform.OS;

  beforeEach(async () => {
    jest.clearAllMocks();
    locationMock.getForegroundPermissionsAsync.mockResolvedValue(granted);
    locationMock.requestForegroundPermissionsAsync.mockResolvedValue(granted);
    locationMock.getBackgroundPermissionsAsync.mockResolvedValue(denied);
    locationMock.requestBackgroundPermissionsAsync.mockResolvedValue(denied);
    pedometerMock.getPermissionsAsync.mockResolvedValue(granted);
    pedometerMock.requestPermissionsAsync.mockResolvedValue(granted);
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: originalPlatform });
  });

  it('only requests missing permissions and stops before motion on refusal', async () => {
    locationMock.getForegroundPermissionsAsync.mockResolvedValue(denied);
    locationMock.requestForegroundPermissionsAsync.mockResolvedValue(denied);
    pedometerMock.getPermissionsAsync.mockResolvedValue(denied);
    const result = await permissionManager.requestForRunning(() => true);
    expect(result.canStartRunning).toBe(false);
    expect(locationMock.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(pedometerMock.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(locationMock.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('requests motion without asking again for existing precise location', async () => {
    pedometerMock.getPermissionsAsync.mockResolvedValue(denied);
    const result = await permissionManager.requestForRunning(() => true);
    expect(result.canStartRunning).toBe(true);
    expect(locationMock.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(pedometerMock.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it('does not ask for motion after leaving the requesting screen', async () => {
    let current = true;
    locationMock.getForegroundPermissionsAsync.mockResolvedValue(denied);
    locationMock.requestForegroundPermissionsAsync.mockImplementationOnce(async () => {
      current = false;
      return granted;
    });
    pedometerMock.getPermissionsAsync.mockResolvedValue(denied);
    await permissionManager.requestForRunning(() => current);
    expect(pedometerMock.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('never prompts again when the OS requires a settings change', async () => {
    locationMock.getForegroundPermissionsAsync.mockResolvedValue({ ...denied, canAskAgain: false });
    const result = await permissionManager.requestForRunning(() => true);
    expect(result.canRequest).toBe(false);
    expect(locationMock.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('allows running and shows no missing permission with while-in-use location and motion', async () => {
    const result = await permissionManager.checkRequiredPermissions();
    expect(result.canStartRunning).toBe(true);
    expect(permissionManager.getMissingPermissionsMessage(result)).toBe('');
    expect(locationMock.getBackgroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('still blocks running when location is denied', async () => {
    locationMock.getForegroundPermissionsAsync.mockResolvedValue(denied);
    const result = await permissionManager.checkRequiredPermissions();
    expect(result.canStartRunning).toBe(false);
    expect(permissionManager.getMissingPermissionsMessage(result)).toContain('위치 (사용 중)');
    expect(permissionManager.getMissingPermissionsMessage(result)).not.toContain('항상');
  });

  describe.each(['ios', 'android'] as const)('on %s', (platform) => {
    beforeEach(() => {
      Object.defineProperty(Platform, 'OS', { configurable: true, value: platform });
    });

    it('does not start or request motion after reduced accuracy is selected', async () => {
      const reduced: Location.LocationPermissionResponse =
        platform === 'ios'
          ? { ...granted, ios: { scope: 'whenInUse', accuracy: 'reduced' } }
          : { ...granted, android: { accuracy: 'coarse' } };
      locationMock.getForegroundPermissionsAsync.mockResolvedValue(reduced);
      pedometerMock.getPermissionsAsync.mockResolvedValue(denied);
      expect(await permissionManager.checkRequiredPermissions()).toMatchObject({
        canStartRunning: false,
        needsPreciseLocation: true,
      });
      const result = await permissionManager.requestForRunning(() => true);
      expect(result.canStartRunning).toBe(false);
      expect(pedometerMock.requestPermissionsAsync).not.toHaveBeenCalled();
    });

    it('still blocks running when motion is denied', async () => {
      pedometerMock.getPermissionsAsync.mockResolvedValue(denied);
      const result = await permissionManager.checkRequiredPermissions();
      expect(result.canStartRunning).toBe(false);
      expect(permissionManager.getMissingPermissionsMessage(result)).toContain(
        platform === 'android' ? '신체 활동' : '동작 및 피트니스',
      );
    });
  });
});
