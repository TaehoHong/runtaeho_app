import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { Item } from '~/features/avatar';
import { useCharacterRuntimeBootstrap } from './useCharacterRuntimeBootstrap';

const mockWaitForReady = jest.fn();
const mockSyncAvatar = jest.fn();
const mockGetCharacterRuntime = jest.fn();

jest.mock('~/features/character/runtime/characterRuntimeAccessor', () => ({
  getCharacterRuntime: (...args: unknown[]) => mockGetCharacterRuntime(...args),
}));

const item: Item = {
  id: 1,
  itemType: { id: 1, name: 'Hair' },
  name: 'New_Hair_01',
  unityFilePath: 'Assets/05.Resource/Hair/',
  filePath: 'assets/items/Hair/New_Hair_01.png',
  point: 0,
  createdAt: '2026-06-24T00:00:00.000Z',
};

describe('useCharacterRuntimeBootstrap', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockWaitForReady.mockResolvedValue({ ready: true, timedOut: false });
    mockSyncAvatar.mockResolvedValue('applied');
    mockGetCharacterRuntime.mockReturnValue({
      waitForReady: (...args: unknown[]) => mockWaitForReady(...args),
      syncAvatar: (...args: unknown[]) => mockSyncAvatar(...args),
    });
  });

  it('starts the configured character runtime and syncs the initial avatar without Character bootstrap', async () => {
    const getInitialAvatarPayload = jest.fn(() => ({
      items: [item],
      hairColor: '#332211',
    }));

    const { result } = renderHook(() =>
      useCharacterRuntimeBootstrap({
        autoStart: false,
        waitForAvatar: true,
        timeout: 1234,
        getInitialAvatarPayload,
      }),
    );

    expect(result.current.isCharacterStarted).toBe(false);

    act(() => {
      result.current.startCharacterRuntime();
    });

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
      expect(result.current.canSendMessage).toBe(true);
      expect(result.current.isInitialAvatarSynced).toBe(true);
      expect(result.current.bootstrapPhase).toBe('done');
    });

    expect(mockWaitForReady).toHaveBeenCalledWith({
      waitForAvatar: true,
      timeoutMs: 1234,
      forceReadyOnTimeout: true,
    });
    expect(mockSyncAvatar).toHaveBeenCalledWith([item], '#332211', {
      waitForReady: false,
    });
  });

  it('waits for an initial avatar payload when the runtime is ready but no payload exists yet', async () => {
    const { result, rerender } = renderHook(
      ({ payload }: { payload: { items: Item[]; hairColor?: string } | null }) =>
        useCharacterRuntimeBootstrap({
          autoStart: false,
          waitForAvatar: false,
          getInitialAvatarPayload: () => payload,
        }),
      { initialProps: { payload: null } },
    );

    act(() => {
      result.current.startCharacterRuntime();
    });

    await waitFor(() => {
      expect(result.current.canSendMessage).toBe(true);
      expect(result.current.bootstrapPhase).toBe('waiting-payload');
    });
    expect(mockSyncAvatar).not.toHaveBeenCalled();

    rerender({ payload: { items: [item] } });

    await waitFor(() => {
      expect(result.current.isInitialAvatarSynced).toBe(true);
      expect(result.current.bootstrapPhase).toBe('done');
    });
    expect(mockSyncAvatar).toHaveBeenCalledWith([item], undefined, {
      waitForReady: false,
    });
  });
});
