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

  it('marks a measured JS surface visible and hides it when its owner exits', () => {
    const viewport = { owner: 'avatar' as const, frame: { x: 24, y: 116, width: 354, height: 300 } };
    useCharacterViewportStore.getState().setActiveViewport(viewport);
    expect(useCharacterViewportStore.getState().isSurfaceVisible).toBe(false);

    useCharacterViewportStore.getState().setRenderedViewport(viewport);
    expect(useCharacterViewportStore.getState().isSurfaceVisible).toBe(true);

    useCharacterViewportStore.getState().clearActiveViewport('running');
    expect(useCharacterViewportStore.getState().isSurfaceVisible).toBe(true);

    useCharacterViewportStore.getState().clearActiveViewport('avatar');
    expect(useCharacterViewportStore.getState().isSurfaceVisible).toBe(false);
  });

  it('hides the surface when the rendered viewport is removed', () => {
    useCharacterViewportStore.getState().setRenderedViewport({
      owner: 'avatar', frame: { x: 24, y: 116, width: 354, height: 300 },
    });
    expect(useCharacterViewportStore.getState().isSurfaceVisible).toBe(true);
    useCharacterViewportStore.getState().setRenderedViewport(null);
    expect(useCharacterViewportStore.getState().isSurfaceVisible).toBe(false);
  });

  it('does not expose the legacy Character reset alias', () => {
    expect('resetCharacterState' in useCharacterViewportStore.getState()).toBe(false);
  });
});
