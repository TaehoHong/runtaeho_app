import { useCharacterStore } from '../characterStore';

describe('characterStore viewport dedupe', () => {
  beforeEach(() => {
    useCharacterStore.getState().resetCharacterState();
  });

  it('skips redundant active viewport updates when the visible frame is unchanged', () => {
    const subscriber = jest.fn();
    const unsubscribe = useCharacterStore.subscribe(subscriber);

    useCharacterStore.getState().setActiveViewport({
      owner: 'share',
      frame: { x: 16, y: 115, width: 280, height: 350 },
      borderRadius: 16,
    });

    useCharacterStore.getState().setActiveViewport({
      owner: 'share',
      frame: { x: 16, y: 115, width: 280, height: 350 },
      borderRadius: 16,
    });

    unsubscribe();

    expect(subscriber).toHaveBeenCalledTimes(1);
  });

  it('skips redundant session status writes when status, reason, and owner are unchanged', () => {
    const subscriber = jest.fn();
    const unsubscribe = useCharacterStore.subscribe(subscriber);

    useCharacterStore.getState().setSessionStatus('attached_visible', 'viewport:share', 'share');
    useCharacterStore.getState().setSessionStatus('attached_visible', 'viewport:share', 'share');

    unsubscribe();

    expect(subscriber).toHaveBeenCalledTimes(1);
    expect(useCharacterStore.getState().sessionTransitions).toHaveLength(1);
  });

  it('resets surface visibility when character state is reset', () => {
    useCharacterStore.getState().setSurfaceVisible(true);

    expect(useCharacterStore.getState().isSurfaceVisible).toBe(true);

    useCharacterStore.getState().resetCharacterState();

    expect(useCharacterStore.getState().isSurfaceVisible).toBe(false);
  });

  it('keeps the outgoing Character viewport visible until its native transition ends', () => {
    const viewport = { owner: 'share' as const, frame: { x: 16, y: 115, width: 280, height: 350 } };
    useCharacterStore.getState().setActiveViewport(viewport);
    useCharacterStore.getState().setRenderedViewport(viewport);
    useCharacterStore.getState().beginViewportExit('share', 'share-route');

    useCharacterStore.getState().clearActiveViewport('share');

    expect(useCharacterStore.getState().activeViewport).toEqual(viewport);
    expect(useCharacterStore.getState().renderedViewport).toEqual(viewport);
    expect(useCharacterStore.getState().isCharacterViewVisible).toBe(true);

    useCharacterStore.getState().completeViewportExit('share-route');

    expect(useCharacterStore.getState().activeViewport).toBeNull();
    expect(useCharacterStore.getState().renderedViewport).toBeNull();
    expect(useCharacterStore.getState().isCharacterViewVisible).toBe(false);
  });

  it('does not let an old exit hide a new claim, including the same owner and frame', () => {
    const viewport = {
      owner: 'avatar' as const,
      frame: { x: 20, y: 100, width: 300, height: 300 },
    };
    useCharacterStore.getState().setActiveViewport(viewport);
    useCharacterStore.getState().beginViewportExit('avatar', 'old-avatar-route');
    useCharacterStore.getState().clearActiveViewport('avatar');

    useCharacterStore.getState().setActiveViewport({ ...viewport });
    useCharacterStore.getState().completeViewportExit('old-avatar-route');

    expect(useCharacterStore.getState().activeViewport).toEqual(viewport);
    expect(useCharacterStore.getState().isCharacterViewVisible).toBe(true);
  });

  it('allows a forced clear during a retained exit', () => {
    useCharacterStore.getState().setActiveViewport({
      owner: 'avatar',
      frame: { x: 20, y: 100, width: 300, height: 300 },
    });
    useCharacterStore.getState().beginViewportExit('avatar', 'avatar-route');
    useCharacterStore.getState().clearActiveViewport();

    expect(useCharacterStore.getState().activeViewport).toBeNull();
    expect(useCharacterStore.getState().isCharacterViewVisible).toBe(false);
  });

  it('clears normally if the native transition completes before React cleanup', () => {
    useCharacterStore.getState().setActiveViewport({
      owner: 'avatar',
      frame: { x: 20, y: 100, width: 300, height: 300 },
    });
    useCharacterStore.getState().beginViewportExit('avatar', 'avatar-route');
    useCharacterStore.getState().completeViewportExit('avatar-route');
    useCharacterStore.getState().clearActiveViewport('avatar');

    expect(useCharacterStore.getState().activeViewport).toBeNull();
    expect(useCharacterStore.getState().isCharacterViewVisible).toBe(false);
  });
});
