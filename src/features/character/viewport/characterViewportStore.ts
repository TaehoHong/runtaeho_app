import { create } from 'zustand';

export interface CharacterViewportFrame {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CharacterViewport {
  owner: 'running' | 'share' | 'avatar' | 'league';
  frame: CharacterViewportFrame;
  borderRadius?: number;
}

export interface RenderedCharacterViewport {
  owner: CharacterViewport['owner'];
  frame: CharacterViewportFrame;
}

interface CharacterViewportState {
  isSurfaceVisible: boolean;
  activeViewport: CharacterViewport | null;
  renderedViewport: RenderedCharacterViewport | null;
  lastInteraction: string | null;
  setSurfaceVisible: (isSurfaceVisible: boolean) => void;
  setActiveViewport: (viewport: CharacterViewport) => void;
  clearActiveViewport: (owner?: CharacterViewport['owner']) => void;
  setRenderedViewport: (viewport: RenderedCharacterViewport | null) => void;
  resetCharacterViewportState: () => void;
}

const VIEWPORT_FRAME_EPSILON = 0.5;

const areViewportFramesEqual = (
  left: CharacterViewportFrame,
  right: CharacterViewportFrame
): boolean =>
  Math.abs(left.x - right.x) <= VIEWPORT_FRAME_EPSILON
  && Math.abs(left.y - right.y) <= VIEWPORT_FRAME_EPSILON
  && Math.abs(left.width - right.width) <= VIEWPORT_FRAME_EPSILON
  && Math.abs(left.height - right.height) <= VIEWPORT_FRAME_EPSILON;

const areActiveViewportsEqual = (
  left: CharacterViewport | null,
  right: CharacterViewport
): boolean =>
  !!left
  && left.owner === right.owner
  && (left.borderRadius ?? 0) === (right.borderRadius ?? 0)
  && areViewportFramesEqual(left.frame, right.frame);

const areRenderedViewportsEqual = (
  left: RenderedCharacterViewport | null,
  right: RenderedCharacterViewport
): boolean =>
  !!left
  && left.owner === right.owner
  && areViewportFramesEqual(left.frame, right.frame);

const initialState = {
  isSurfaceVisible: false,
  activeViewport: null,
  renderedViewport: null,
  lastInteraction: null,
};

export const useCharacterViewportStore = create<CharacterViewportState>((set) => {
  const resetCharacterViewportState = () => set(initialState);

  return {
    ...initialState,

    setSurfaceVisible: (isSurfaceVisible) =>
      set((state) => {
        if (state.isSurfaceVisible === isSurfaceVisible) {
          return state;
        }

        return {
          isSurfaceVisible,
          lastInteraction: new Date().toISOString(),
        };
      }),

    setActiveViewport: (activeViewport) =>
      set((state) => {
        if (areActiveViewportsEqual(state.activeViewport, activeViewport)) {
          return state;
        }

        return {
          activeViewport,
          lastInteraction: new Date().toISOString(),
        };
      }),

    clearActiveViewport: (owner) =>
      set((state) => {
        if (!state.activeViewport) {
          return state;
        }

        if (owner && state.activeViewport.owner !== owner) {
          return state;
        }

        return {
          activeViewport: null,
          renderedViewport: null,
          isSurfaceVisible: false,
          lastInteraction: new Date().toISOString(),
        };
      }),

    setRenderedViewport: (renderedViewport) =>
      set((state) => {
        if (
          renderedViewport
          && state.isSurfaceVisible
          && areRenderedViewportsEqual(state.renderedViewport, renderedViewport)
        ) {
          return state;
        }

        if (!renderedViewport && !state.renderedViewport && !state.isSurfaceVisible) {
          return state;
        }

        return {
          renderedViewport,
          isSurfaceVisible: !!renderedViewport,
          lastInteraction: new Date().toISOString(),
        };
      }),

    resetCharacterViewportState,
  };
});
