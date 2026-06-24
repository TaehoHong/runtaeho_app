import { act, renderHook } from '@testing-library/react-native';
import { useLeagueResultAnimation } from './useLeagueResultAnimation';
import { LeagueResultStatus } from '../models';

const mockRuntimeSetCharacterMotion = jest.fn();
const mockGetCharacterRuntime = jest.fn();
const mockUseCharacterBootstrap = jest.fn();
const mockHandleCharacterReady = jest.fn();

jest.mock('~/features/character/runtime/characterRuntimeAccessor', () => ({
  getCharacterRuntime: (...args: unknown[]) => mockGetCharacterRuntime(...args),
}));

jest.mock('~/features/character/hooks/useCharacterBootstrap', () => ({
  useCharacterBootstrap: (...args: unknown[]) => mockUseCharacterBootstrap(...args),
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
    mockGetCharacterRuntime.mockReturnValue({
      setCharacterMotion: (...args: unknown[]) => mockRuntimeSetCharacterMotion(...args),
    });
    mockUseCharacterBootstrap.mockReturnValue({
      isReady: true,
      isCharacterStarted: true,
      handleCharacterReady: mockHandleCharacterReady,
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

    expect(result.current.isCharacterReady).toBe(true);
    expect(result.current.isCharacterStarted).toBe(true);

    await act(async () => {
      jest.advanceTimersByTime(501);
      await Promise.resolve();
    });

    expect(mockGetCharacterRuntime).toHaveBeenCalled();
    expect(mockRuntimeSetCharacterMotion).toHaveBeenCalledWith('ATTACK');
  });
});
