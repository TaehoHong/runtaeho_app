import React from 'react';
import { act, screen, waitFor } from '@testing-library/react-native';
import type { EquippedItemsMap, Item } from '~/features/avatar';
import { AvatarPreview } from '~/features/avatar/screens/avatar/AvatarPreview';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import type { RenderedCharacterViewport, CharacterViewport } from '~/stores/character/characterStore';

const mockSyncAvatar = jest.fn<Promise<'applied' | 'empty' | 'failed'>, [Item[], string]>();
const mockUseCharacterBootstrap = jest.fn();
const mockUseFocusEffect = jest.fn();
const mockSetActiveViewport = jest.fn();
const mockClearActiveViewport = jest.fn();
let mockIsSurfaceVisible = true;
let mockActiveViewport: CharacterViewport | null;
let mockRenderedViewport: RenderedCharacterViewport | null;
const originalRequestAnimationFrame = global.requestAnimationFrame;

jest.mock('~/features/character/session/services/CharacterService', () => ({
  characterService: {
    syncAvatar: (items: Item[], hairColor: string) => mockSyncAvatar(items, hairColor),
  },
}));

jest.mock('~/features/character/session/hooks', () => ({
  useCharacterBootstrap: (...args: unknown[]) => mockUseCharacterBootstrap(...args),
}));

jest.mock('expo-router/react-navigation', () => ({
  useFocusEffect: (...args: unknown[]) => mockUseFocusEffect(...args),
}));

jest.mock('~/stores/character/characterStore', () => ({
  useCharacterStore: (
    selector: (state: {
      setActiveViewport: typeof mockSetActiveViewport;
      clearActiveViewport: typeof mockClearActiveViewport;
      isSurfaceVisible: boolean;
      activeViewport: CharacterViewport | null;
      renderedViewport: RenderedCharacterViewport | null;
    }) => unknown
  ) =>
    selector({
      setActiveViewport: mockSetActiveViewport,
      clearActiveViewport: mockClearActiveViewport,
      isSurfaceVisible: mockIsSurfaceVisible,
      activeViewport: mockActiveViewport,
      renderedViewport: mockRenderedViewport,
    }),
}));

function createHairItem(id: number): Item {
  return {
    id,
    itemType: {
      id: 1,
      name: '머리',
    },
    name: `New_Hair_${id}`,
    unityFilePath: `Assets/05.Resource/Hair/New_Hair_${id}.png`,
    filePath: `/assets/items/Hair/New_Hair_${id}.png`,
    point: 100,
    createdAt: new Date().toISOString(),
    isOwned: true,
  };
}

describe('AvatarPreview initial sync', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsSurfaceVisible = true;
    mockActiveViewport = { owner: 'avatar', frame: { x: 20, y: 100, width: 300, height: 300 } };
    mockRenderedViewport = { ...mockActiveViewport };
    global.requestAnimationFrame = ((callback: FrameRequestCallback) => {
      callback(0);
      return 0;
    }) as typeof requestAnimationFrame;
    mockSyncAvatar.mockResolvedValue('applied');
    mockUseCharacterBootstrap.mockReturnValue({
      canSendMessage: true,
      isInitialAvatarSynced: true,
      isCharacterStarted: true,
    });
    mockUseFocusEffect.mockImplementation((callback: () => void | (() => void)) => {
      callback();
    });
  });

  afterAll(() => {
    global.requestAnimationFrame = originalRequestAnimationFrame;
  });

  it('syncs only changed payload after initial bootstrap sync is complete', async () => {
    const equippedItems: EquippedItemsMap = {
      1: createHairItem(1),
    };

    const { rerender } = renderWithProviders(
      <AvatarPreview equippedItems={equippedItems} hairColor="#000000" />
    );

    expect(screen.getByTestId('avatar-preview-viewport')).toBeTruthy();
    expect(mockSyncAvatar).toHaveBeenCalledTimes(0);

    rerender(<AvatarPreview equippedItems={equippedItems} hairColor="#000000" />);

    expect(mockSyncAvatar).toHaveBeenCalledTimes(0);

    rerender(<AvatarPreview equippedItems={equippedItems} hairColor="#8B4513" />);

    await waitFor(() => {
      expect(mockSyncAvatar).toHaveBeenCalledTimes(1);
    });
  });

  describe('preview loading feedback', () => {
    const props = { equippedItems: { 1: createHairItem(1) }, hairColor: '#000000' };
    const advance = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });

    beforeEach(() => { jest.useFakeTimers(); });
    afterEach(() => { jest.useRealTimers(); });

    it('starts immediately and cancels feedback when the surface becomes ready quickly', () => {
      mockIsSurfaceVisible = false;
      const { rerender } = renderWithProviders(<AvatarPreview {...props} />);
      expect(mockUseCharacterBootstrap).toHaveBeenCalledWith(expect.objectContaining({ startDelay: 0 }));
      expect(screen.getByTestId('avatar-preview-viewport')).toBeTruthy();
      advance(149);
      expect(screen.queryByRole('progressbar')).toBeNull();

      mockIsSurfaceVisible = true;
      rerender(<AvatarPreview {...props} />);
      advance(500);
      expect(screen.queryByRole('progressbar')).toBeNull();
    });

    it('waits for both the surface and the initial outfit even when the viewport matches', () => {
      mockIsSurfaceVisible = false;
      const { rerender } = renderWithProviders(<AvatarPreview {...props} />);
      advance(150);
      expect(screen.getByRole('progressbar')).toBeTruthy();

      mockIsSurfaceVisible = true;
      mockUseCharacterBootstrap.mockReturnValueOnce({
        canSendMessage: true,
        isInitialAvatarSynced: false,
        isCharacterStarted: true,
      });
      rerender(<AvatarPreview {...props} />);
      expect(screen.getByRole('progressbar')).toBeTruthy();

      rerender(<AvatarPreview {...props} />);
      expect(screen.queryByRole('progressbar')).toBeNull();
    });

    it('shows feedback only for a slow viewport and removes it as soon as the frame matches', () => {
      mockActiveViewport = { owner: 'running', frame: { x: 0, y: 0, width: 400, height: 400 } };
      mockRenderedViewport = { ...mockActiveViewport };
      const { rerender } = renderWithProviders(<AvatarPreview {...props} />);
      advance(149);
      expect(screen.queryByRole('progressbar')).toBeNull();
      advance(1);
      expect(screen.getByRole('progressbar')).toBeTruthy();

      mockActiveViewport = { owner: 'avatar', frame: { x: 20, y: 100, width: 300, height: 300 } };
      mockRenderedViewport = null;
      rerender(<AvatarPreview {...props} />);
      expect(screen.getByRole('progressbar')).toBeTruthy();

      mockRenderedViewport = { ...mockActiveViewport };
      rerender(<AvatarPreview {...props} />);
      expect(screen.queryByRole('progressbar')).toBeNull();
    });
  });
});
