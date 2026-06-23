import { act, renderHook } from '@testing-library/react-native';
import { useLeagueResultAnimation } from './useLeagueResultAnimation';
import { LeagueResultStatus } from '../models';

const mockRuntimeSetCharacterMotion = jest.fn();
const mockUnityServiceSetCharacterMotion = jest.fn();
const mockGetCharacterRuntime = jest.fn();
const mockUseUnityBootstrap = jest.fn();
const mockHandleUnityReady = jest.fn();

jest.mock('~/features/character', () => ({
  getCharacterRuntime: (...args: unknown[]) => mockGetCharacterRuntime(...args),
}));

jest.mock('~/features/unity/services/UnityService', () => ({
  unityService: {
    setCharacterMotion: (...args: unknown[]) => mockUnityServiceSetCharacterMotion(...args),
  },
}));

jest.mock('~/features/unity/hooks', () => ({
  useUnityBootstrap: (...args: unknown[]) => mockUseUnityBootstrap(...args),
}));

jest.mock('~/stores/user/userStore', () => ({
  useUserStore: (
    selector: (state: { equippedItems: Record<number, unknown>; hairColor: string }) => unknown
  ) =>
    selector({
      equippedItems: {},
      hairColor: '#000000',
    }),
}));

describe('useLeagueResultAnimation', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockRuntimeSetCharacterMotion.mockResolvedValue(undefined);
    mockUnityServiceSetCharacterMotion.mockResolvedValue(undefined);
    mockGetCharacterRuntime.mockReturnValue({
      setCharacterMotion: (...args: unknown[]) => mockRuntimeSetCharacterMotion(...args),
    });
    mockUseUnityBootstrap.mockReturnValue({
      isReady: true,
      isUnityStarted: true,
      handleUnityReady: mockHandleUnityReady,
      isInitialAvatarSynced: true,
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('plays the result motion through the character runtime after avatar sync', async () => {
    const { result } = renderHook(() =>
      useLeagueResultAnimation({
        resultStatus: LeagueResultStatus.PROMOTED,
      })
    );

    expect(result.current.isUnityReady).toBe(true);
    expect(result.current.isUnityStarted).toBe(true);

    await act(async () => {
      jest.advanceTimersByTime(501);
      await Promise.resolve();
    });

    expect(mockGetCharacterRuntime).toHaveBeenCalled();
    expect(mockRuntimeSetCharacterMotion).toHaveBeenCalledWith('ATTACK');
    expect(mockUnityServiceSetCharacterMotion).not.toHaveBeenCalled();
  });
});
