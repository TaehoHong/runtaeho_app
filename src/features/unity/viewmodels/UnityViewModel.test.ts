import { act, renderHook } from '@testing-library/react-native';
import type { Item } from '~/features/avatar';
import { useUnityViewModel } from './UnityViewModel';

const mockRuntimeSetCharacterSpeed = jest.fn();
const mockRuntimeStopCharacter = jest.fn();
const mockRuntimeSetCharacterMotion = jest.fn();
const mockRuntimeChangeAvatar = jest.fn();
const mockUnityServiceSetCharacterSpeed = jest.fn();
const mockUnityServiceStopCharacter = jest.fn();
const mockUnityServiceSetCharacterMotion = jest.fn();
const mockUnityServiceChangeAvatar = jest.fn();
const mockGetCharacterRuntime = jest.fn();
const mockSetLoading = jest.fn();
const mockSetError = jest.fn();
const mockClearError = jest.fn();
const mockUpdateCharacterState = jest.fn();
const mockSetUnityViewVisible = jest.fn();

const item: Item = {
  id: 21,
  itemType: {
    id: 1,
    name: '머리',
  },
  name: 'Hair 21',
  unityFilePath: 'Assets/05.Resource/Hair/Hair_21.png',
  filePath: '/assets/items/Hair/Hair_21.png',
  point: 100,
  createdAt: '2026-01-01T00:00:00.000Z',
  isOwned: true,
};

jest.mock('../../../stores/unity/unityStore', () => ({
  useUnityStore: (
    selector: (state: {
      isConnected: boolean;
      isLoading: boolean;
      error: null;
      characterState: {
        speed: number;
        isMoving: boolean;
        motion: string;
        timestamp: string;
      };
      unityStatus: string;
      isUnityViewVisible: boolean;
      setLoading: typeof mockSetLoading;
      setError: typeof mockSetError;
      clearError: typeof mockClearError;
      updateCharacterState: typeof mockUpdateCharacterState;
      setUnityViewVisible: typeof mockSetUnityViewVisible;
    }) => unknown
  ) =>
    selector({
      isConnected: true,
      isLoading: false,
      error: null,
      characterState: {
        speed: 1,
        isMoving: true,
        motion: 'MOVE',
        timestamp: 'old',
      },
      unityStatus: 'ready',
      isUnityViewVisible: true,
      setLoading: mockSetLoading,
      setError: mockSetError,
      clearError: mockClearError,
      updateCharacterState: mockUpdateCharacterState,
      setUnityViewVisible: mockSetUnityViewVisible,
    }),
}));

jest.mock('~/features/unity/services/UnityService', () => ({
  unityService: {
    setCharacterSpeed: (...args: unknown[]) => mockUnityServiceSetCharacterSpeed(...args),
    stopCharacter: (...args: unknown[]) => mockUnityServiceStopCharacter(...args),
    setCharacterMotion: (...args: unknown[]) => mockUnityServiceSetCharacterMotion(...args),
    changeAvatar: (...args: unknown[]) => mockUnityServiceChangeAvatar(...args),
  },
}));

jest.mock('~/features/character', () => ({
  getCharacterRuntime: (...args: unknown[]) => mockGetCharacterRuntime(...args),
}));

describe('useUnityViewModel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRuntimeSetCharacterSpeed.mockResolvedValue(undefined);
    mockRuntimeStopCharacter.mockResolvedValue(undefined);
    mockRuntimeSetCharacterMotion.mockResolvedValue(undefined);
    mockRuntimeChangeAvatar.mockResolvedValue(undefined);
    mockUnityServiceSetCharacterSpeed.mockResolvedValue(undefined);
    mockUnityServiceStopCharacter.mockResolvedValue(undefined);
    mockUnityServiceSetCharacterMotion.mockResolvedValue(undefined);
    mockUnityServiceChangeAvatar.mockResolvedValue(undefined);
    mockGetCharacterRuntime.mockReturnValue({
      setCharacterSpeed: (...args: unknown[]) => mockRuntimeSetCharacterSpeed(...args),
      stopCharacter: (...args: unknown[]) => mockRuntimeStopCharacter(...args),
      setCharacterMotion: (...args: unknown[]) => mockRuntimeSetCharacterMotion(...args),
      changeAvatar: (...args: unknown[]) => mockRuntimeChangeAvatar(...args),
    });
  });

  it('routes character commands through the character runtime', async () => {
    const { result } = renderHook(() => useUnityViewModel());

    await act(async () => {
      await result.current.setCharacterSpeed(4.5);
      await result.current.stopCharacter();
      await result.current.setCharacterMotion('ATTACK');
      await result.current.changeAvatar([item]);
    });

    expect(mockRuntimeSetCharacterSpeed).toHaveBeenCalledWith(4.5);
    expect(mockRuntimeStopCharacter).toHaveBeenCalledTimes(1);
    expect(mockRuntimeSetCharacterMotion).toHaveBeenCalledWith('ATTACK');
    expect(mockRuntimeChangeAvatar).toHaveBeenCalledWith([item]);
    expect(mockUnityServiceSetCharacterSpeed).not.toHaveBeenCalled();
    expect(mockUnityServiceStopCharacter).not.toHaveBeenCalled();
    expect(mockUnityServiceSetCharacterMotion).not.toHaveBeenCalled();
    expect(mockUnityServiceChangeAvatar).not.toHaveBeenCalled();
  });
});
