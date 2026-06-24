import React from 'react';
import { screen, waitFor } from '@testing-library/react-native';
import type { EquippedItemsMap, Item } from '~/features/avatar';
import { AvatarPreview } from '~/features/avatar/views/components/AvatarPreview';
import { renderWithProviders } from '~/test-utils/renderWithProviders';

const mockRuntimeSyncAvatar = jest.fn<
  Promise<'applied' | 'empty' | 'failed'>,
  [Item[], string, { waitForReady?: boolean }?]
>();
const mockGetCharacterRuntime = jest.fn();
const mockUseCharacterBootstrap = jest.fn();
const mockUseFocusEffect = jest.fn();
const mockSetActiveViewport = jest.fn();
const mockClearActiveViewport = jest.fn();
const mockCharacterLoadingState = jest.fn();
let mockIsSurfaceVisible = true;
const originalRequestAnimationFrame = global.requestAnimationFrame;

jest.mock('~/features/character/runtime/characterRuntimeAccessor', () => ({
  getCharacterRuntime: (...args: unknown[]) => mockGetCharacterRuntime(...args),
}));

jest.mock('~/features/character/hooks/useCharacterBootstrap', () => ({
  useCharacterBootstrap: (...args: unknown[]) => mockUseCharacterBootstrap(...args),
}));

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (...args: unknown[]) => mockUseFocusEffect(...args),
}));

jest.mock('~/features/character/viewport/characterViewportStore', () => ({
  useCharacterViewportStore: (
    selector: (state: {
      setActiveViewport: typeof mockSetActiveViewport;
      clearActiveViewport: typeof mockClearActiveViewport;
      isSurfaceVisible: boolean;
    }) => unknown
  ) =>
    selector({
      setActiveViewport: mockSetActiveViewport,
      clearActiveViewport: mockClearActiveViewport,
      isSurfaceVisible: mockIsSurfaceVisible,
    }),
}));

jest.mock('~/features/character/components/CharacterLoadingState', () => ({
  CharacterLoadingState: (props: { children?: React.ReactNode; isLoading: boolean }) => {
    mockCharacterLoadingState(props);
    const React = require('react');
    const { View } = require('react-native');
    return React.createElement(View, null, props.children);
  },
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
    global.requestAnimationFrame = ((callback: FrameRequestCallback) => {
      callback(0);
      return 0;
    }) as typeof requestAnimationFrame;
    mockRuntimeSyncAvatar.mockResolvedValue('applied');
    mockGetCharacterRuntime.mockReturnValue({
      syncAvatar: (items: Item[], hairColor: string, options?: { waitForReady?: boolean }) =>
        mockRuntimeSyncAvatar(items, hairColor, options),
    });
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
    expect(mockRuntimeSyncAvatar).toHaveBeenCalledTimes(0);

    rerender(<AvatarPreview equippedItems={equippedItems} hairColor="#000000" />);

    expect(mockRuntimeSyncAvatar).toHaveBeenCalledTimes(0);

    rerender(<AvatarPreview equippedItems={equippedItems} hairColor="#8B4513" />);

    await waitFor(() => {
      expect(mockRuntimeSyncAvatar).toHaveBeenCalledTimes(1);
    });
    expect(mockRuntimeSyncAvatar).toHaveBeenCalledWith(
      [equippedItems[1]],
      '#8B4513',
      { waitForReady: false }
    );
  });

  it('keeps the loading placeholder active until the character surface is visible', () => {
    mockIsSurfaceVisible = false;

    renderWithProviders(
      <AvatarPreview equippedItems={{ 1: createHairItem(1) }} hairColor="#000000" />
    );

    const lastCall =
      mockCharacterLoadingState.mock.calls[mockCharacterLoadingState.mock.calls.length - 1]?.[0];

    expect(lastCall?.isLoading).toBe(true);
  });
});
