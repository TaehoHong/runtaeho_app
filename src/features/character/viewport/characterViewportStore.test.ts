import { useCharacterViewportStore } from './characterViewportStore';

describe('characterViewportStore', () => {
  beforeEach(() => {
    useCharacterViewportStore.getState().resetCharacterViewportState();
  });

  it('skips redundant active viewport updates when the visible frame is unchanged', () => {
    const subscriber = jest.fn();
    const unsubscribe = useCharacterViewportStore.subscribe(subscriber);

    useCharacterViewportStore.getState().setActiveViewport({
      owner: 'share',
      frame: { x: 16, y: 115, width: 280, height: 350 },
      borderRadius: 16,
    });

    useCharacterViewportStore.getState().setActiveViewport({
      owner: 'share',
      frame: { x: 16, y: 115, width: 280, height: 350 },
      borderRadius: 16,
    });

    unsubscribe();

    expect(subscriber).toHaveBeenCalledTimes(1);
  });

  it('clears only the matching owner viewport and rendered frame', () => {
    useCharacterViewportStore.getState().setActiveViewport({
      owner: 'share',
      frame: { x: 16, y: 115, width: 280, height: 350 },
      borderRadius: 16,
    });
    useCharacterViewportStore.getState().setRenderedViewport({
      owner: 'share',
      frame: { x: 16, y: 115, width: 280, height: 350 },
    });

    useCharacterViewportStore.getState().clearActiveViewport('running');

    expect(useCharacterViewportStore.getState().activeViewport?.owner).toBe('share');
    expect(useCharacterViewportStore.getState().renderedViewport?.owner).toBe('share');

    useCharacterViewportStore.getState().clearActiveViewport('share');

    expect(useCharacterViewportStore.getState().activeViewport).toBeNull();
    expect(useCharacterViewportStore.getState().renderedViewport).toBeNull();
  });

  it('resets surface visibility with the character viewport state', () => {
    useCharacterViewportStore.getState().setSurfaceVisible(true);

    expect(useCharacterViewportStore.getState().isSurfaceVisible).toBe(true);

    useCharacterViewportStore.getState().resetCharacterViewportState();

    expect(useCharacterViewportStore.getState().isSurfaceVisible).toBe(false);
  });

  it('does not expose the legacy Unity reset alias', () => {
    expect('resetUnityState' in useCharacterViewportStore.getState()).toBe(false);
  });
});
