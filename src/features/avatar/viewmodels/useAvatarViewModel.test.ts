import { act, renderHook } from '@testing-library/react-native';
import type { Item } from '~/features/avatar';
import { useAvatarViewModel } from './useAvatarViewModel';

const mockRuntimeSyncAvatar = jest.fn();
const mockUnityServiceSyncAvatar = jest.fn();
const mockGetCharacterRuntime = jest.fn();
const mockSetEquippedItems = jest.fn();
const mockSetHairColor = jest.fn();

const globalHairItem: Item = {
  id: 11,
  itemType: {
    id: 1,
    name: '머리',
  },
  name: 'Hair 11',
  unityFilePath: 'Assets/05.Resource/Hair/Hair_11.png',
  filePath: '/assets/items/Hair/Hair_11.png',
  point: 100,
  createdAt: '2026-01-01T00:00:00.000Z',
  isOwned: true,
};

jest.mock('~/features/avatar', () => ({
  ITEM_CATEGORIES: [
    {
      id: 1,
      type: 1,
      name: '머리',
    },
  ],
  ItemStatus: {
    EQUIPPED: 'EQUIPPED',
    OWNED: 'OWNED',
    NOT_OWNED: 'NOT_OWNED',
  },
  useAvatarItems: () => ({
    data: {
      pages: [
        {
          content: [],
        },
      ],
    },
    fetchNextPage: jest.fn(),
    hasNextPage: false,
  }),
  usePurchaseItems: () => ({
    isPending: false,
    mutateAsync: jest.fn(),
  }),
  useUpdateEquippedItems: () => ({
    isPending: false,
    mutateAsync: jest.fn(),
  }),
}));

jest.mock('~/stores/user/userStore', () => ({
  useUserStore: (
    selector: (state: {
      avatarId: number;
      equippedItems: Record<number, Item>;
      totalPoint: number;
      hairColor: string;
      setEquippedItems: typeof mockSetEquippedItems;
      setHairColor: typeof mockSetHairColor;
    }) => unknown
  ) =>
    selector({
      avatarId: 7,
      equippedItems: {
        1: globalHairItem,
      },
      totalPoint: 1000,
      hairColor: '#123456',
      setEquippedItems: mockSetEquippedItems,
      setHairColor: mockSetHairColor,
    }),
}));

jest.mock('~/features/unity/services/UnityService', () => ({
  unityService: {
    syncAvatar: (...args: unknown[]) => mockUnityServiceSyncAvatar(...args),
  },
}));

jest.mock('~/features/character', () => ({
  getCharacterRuntime: (...args: unknown[]) => mockGetCharacterRuntime(...args),
}));

describe('useAvatarViewModel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRuntimeSyncAvatar.mockResolvedValue('applied');
    mockUnityServiceSyncAvatar.mockResolvedValue('applied');
    mockGetCharacterRuntime.mockReturnValue({
      syncAvatar: (...args: unknown[]) => mockRuntimeSyncAvatar(...args),
    });
  });

  it('restores the preview avatar through the character runtime when changes are cancelled', () => {
    const { result } = renderHook(() => useAvatarViewModel());

    act(() => {
      result.current.cancelChanges();
    });

    expect(mockGetCharacterRuntime).toHaveBeenCalled();
    expect(mockRuntimeSyncAvatar).toHaveBeenCalledWith(
      [globalHairItem],
      '#123456',
      { waitForReady: true }
    );
    expect(mockUnityServiceSyncAvatar).not.toHaveBeenCalled();
  });
});
