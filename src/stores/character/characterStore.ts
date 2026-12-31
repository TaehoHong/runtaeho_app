import { doViewportFramesMatch as matchViewportFrames } from '~/features/character/session/utils/viewportFrames';
import { create } from 'zustand';
import type { CharacterMotion } from '~/features/character/runtime/CharacterMotion';
import type {
  MotionState,
  CharacterError,
} from '../../features/character/session/types/CharacterTypes';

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
  avatarScene?: number | undefined;
}

export interface RenderedCharacterViewport {
  owner: CharacterViewport['owner'];
  frame: CharacterViewportFrame;
}

interface CharacterViewportExit {
  routeKey: string;
  viewport: CharacterViewport;
  releaseRequested: boolean;
}

export interface CharacterExitSnapshot {
  uri: string | null;
  sourceRootRouteKey: string;
  onReady: () => void;
  onDestinationReady: () => void;
}

export type CharacterSessionStatus =
  | 'cold'
  | 'booting'
  | 'ready_hidden'
  | 'attached_visible'
  | 'backgrounded'
  | 'reattaching'
  | 'recovering';

export type CharacterReadyEvent = Omit<CharacterReadyEventSnapshot, 'version' | 'timestamp'>;

export interface CharacterReadyEventSnapshot {
  version: number;
  ready?: boolean;
  message?: string;
  type?: string;
  timestamp: string;
  target?: number;
}

export interface CharacterSessionTransition {
  status: CharacterSessionStatus;
  reason: string;
  timestamp: string;
  owner: CharacterViewport['owner'] | null;
}

export interface CharacterSessionDebugCounters {
  attachCount: number;
  hardResetCount: number;
  readyEventCount: number;
  reattachRequestCount: number;
}

const VIEWPORT_FRAME_EPSILON = 0.5;

const areViewportFramesEqual = (
  left: CharacterViewportFrame,
  right: CharacterViewportFrame,
): boolean => matchViewportFrames(left, right, VIEWPORT_FRAME_EPSILON);

const areActiveViewportsEqual = (
  left: CharacterViewport | null,
  right: CharacterViewport,
): boolean =>
  !!left &&
  left.owner === right.owner &&
  left.avatarScene === right.avatarScene &&
  (left.borderRadius ?? 0) === (right.borderRadius ?? 0) &&
  areViewportFramesEqual(left.frame, right.frame);

const areRenderedViewportsEqual = (
  left: RenderedCharacterViewport | null,
  right: RenderedCharacterViewport,
): boolean =>
  !!left && left.owner === right.owner && areViewportFramesEqual(left.frame, right.frame);

/**
 * Character State Interface
 * 순수한 상태만 관리
 */
interface CharacterState {
  // Connection Status
  isConnected: boolean;
  isLoading: boolean;
  error: CharacterError | null;

  // ★ Character Ready 상태 (통합 관리)
  isRendererReady: boolean;
  isAvatarReady: boolean;

  // Character State
  characterState: MotionState | null;

  // UI State
  isCharacterViewVisible: boolean;
  isSurfaceVisible: boolean;
  lastInteraction: string | null;
  activeViewport: CharacterViewport | null;
  renderedViewport: RenderedCharacterViewport | null;
  pendingViewportExit: CharacterViewportExit | null;
  exitSnapshot: CharacterExitSnapshot | null;
  sessionStatus: CharacterSessionStatus;
  reattachToken: number;
  lastCharacterReadyEvent: CharacterReadyEventSnapshot | null;
  sessionTransitions: CharacterSessionTransition[];
  currentAvatarPayloadHash: string | null;
  lastAppliedAvatarHash: string | null;
  lastFailedAvatarHash: string | null;
  debugCounters: CharacterSessionDebugCounters;

  // State Update Actions (Sync only)
  setConnected: (isConnected: boolean) => void;
  setLoading: (isLoading: boolean) => void;
  setError: (error: CharacterError | null) => void;
  clearError: () => void;
  updateCharacterState: (characterState: MotionState) => void;
  setCharacterViewVisible: (isVisible: boolean) => void;
  setSurfaceVisible: (isVisible: boolean) => void;
  setActiveViewport: (viewport: CharacterViewport) => void;
  clearActiveViewport: (owner?: CharacterViewport['owner']) => void;
  beginViewportExit: (owner: CharacterViewport['owner'], routeKey: string) => void;
  completeViewportExit: (routeKey: string) => void;
  setExitSnapshot: (snapshot: CharacterExitSnapshot | null) => void;
  setRenderedViewport: (viewport: RenderedCharacterViewport | null) => void;
  resetCharacterState: () => void;

  // ★ Character Ready 상태 액션
  setRendererReady: (ready: boolean) => void;
  setAvatarReady: (ready: boolean) => void;
  resetReadyStates: () => void;
  setSessionStatus: (
    status: CharacterSessionStatus,
    reason: string,
    owner?: CharacterViewport['owner'] | null,
  ) => void;
  bumpReattachToken: () => void;
  publishCharacterReadyEvent: (event: CharacterReadyEvent) => void;
  setCurrentAvatarPayloadHash: (hash: string | null) => void;
  markAvatarPayloadApplied: (hash: string | null) => void;
  markAvatarPayloadFailed: (hash: string | null) => void;
  invalidateAvatarPayloadApplication: () => void;
  bumpDebugCounter: (counter: keyof CharacterSessionDebugCounters) => void;
}

/**
 * Initial State
 */
const initialState = {
  isConnected: false,
  isLoading: false,
  error: null,
  // ★ Character Ready 상태 초기값
  isRendererReady: false,
  isAvatarReady: false,
  characterState: {
    motion: 'IDLE' as CharacterMotion,
    speed: 0,
    isMoving: false,
    timestamp: new Date().toISOString(),
  },
  isCharacterViewVisible: false,
  isSurfaceVisible: false,
  lastInteraction: null,
  activeViewport: null,
  renderedViewport: null,
  pendingViewportExit: null as CharacterViewportExit | null,
  exitSnapshot: null as CharacterExitSnapshot | null,
  sessionStatus: 'cold' as CharacterSessionStatus,
  reattachToken: 0,
  lastCharacterReadyEvent: null,
  sessionTransitions: [] as CharacterSessionTransition[],
  currentAvatarPayloadHash: null,
  lastAppliedAvatarHash: null,
  lastFailedAvatarHash: null,
  debugCounters: {
    attachCount: 0,
    hardResetCount: 0,
    readyEventCount: 0,
    reattachRequestCount: 0,
  } as CharacterSessionDebugCounters,
};

/**
 * Character Store
 * Phase 2: 비동기 로직 제거됨 - 상태 관리만 수행
 */
export const useCharacterStore = create<CharacterState>((set) => ({
  // Initial State
  ...initialState,

  // ==========================================
  // Sync Actions (상태 업데이트만)
  // ==========================================

  setConnected: (isConnected) =>
    set({
      isConnected,
      lastInteraction: new Date().toISOString(),
    }),

  setLoading: (isLoading) =>
    set({
      isLoading,
    }),

  setError: (error) =>
    set({
      error,
      lastInteraction: new Date().toISOString(),
    }),

  clearError: () => set({ error: null }),

  updateCharacterState: (characterState) =>
    set({
      characterState,
      lastInteraction: new Date().toISOString(),
    }),

  setCharacterViewVisible: (isCharacterViewVisible) =>
    set({
      isCharacterViewVisible,
      lastInteraction: new Date().toISOString(),
    }),

  setSurfaceVisible: (isSurfaceVisible) =>
    set({
      isSurfaceVisible,
      lastInteraction: new Date().toISOString(),
    }),

  setActiveViewport: (activeViewport) =>
    set((state) => {
      if (
        state.isCharacterViewVisible &&
        areActiveViewportsEqual(state.activeViewport, activeViewport) &&
        !state.pendingViewportExit?.releaseRequested
      ) {
        return state;
      }

      return {
        activeViewport,
        pendingViewportExit:
          state.pendingViewportExit &&
          !state.pendingViewportExit.releaseRequested &&
          state.pendingViewportExit.viewport.owner === activeViewport.owner
            ? { ...state.pendingViewportExit, viewport: activeViewport }
            : null,
        isCharacterViewVisible: true,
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

      // React cleanup can run before the outgoing native screen disappears.
      if (owner && state.pendingViewportExit?.viewport === state.activeViewport) {
        return {
          pendingViewportExit: { ...state.pendingViewportExit, releaseRequested: true },
        };
      }

      return {
        activeViewport: null,
        renderedViewport: null,
        pendingViewportExit: null,
        isCharacterViewVisible: false,
        lastInteraction: new Date().toISOString(),
      };
    }),

  beginViewportExit: (owner, routeKey) =>
    set((state) => {
      if (!state.activeViewport || state.activeViewport.owner !== owner) {
        return state;
      }
      return {
        pendingViewportExit: { routeKey, viewport: state.activeViewport, releaseRequested: false },
      };
    }),

  completeViewportExit: (routeKey) =>
    set((state) => {
      const exit = state.pendingViewportExit;
      if (!exit || exit.routeKey !== routeKey) {
        return state;
      }
      if (!exit.releaseRequested || state.activeViewport !== exit.viewport) {
        return { pendingViewportExit: null };
      }
      return {
        activeViewport: null,
        renderedViewport: null,
        pendingViewportExit: null,
        isCharacterViewVisible: false,
        lastInteraction: new Date().toISOString(),
      };
    }),

  setExitSnapshot: (exitSnapshot) => set({ exitSnapshot }),

  setRenderedViewport: (renderedViewport) =>
    set((state) => {
      if (renderedViewport && areRenderedViewportsEqual(state.renderedViewport, renderedViewport)) {
        return state;
      }

      if (!renderedViewport && !state.renderedViewport) {
        return state;
      }

      return {
        renderedViewport,
        lastInteraction: new Date().toISOString(),
      };
    }),

  resetCharacterState: () => set(initialState),

  // ★ Character Ready 상태 액션
  setRendererReady: (isRendererReady) =>
    set({
      isRendererReady,
      lastInteraction: new Date().toISOString(),
    }),

  setAvatarReady: (isAvatarReady) =>
    set({
      isAvatarReady,
      lastFailedAvatarHash: null,
      lastInteraction: new Date().toISOString(),
    }),

  resetReadyStates: () =>
    set({
      isRendererReady: false,
      isAvatarReady: false,
      lastInteraction: new Date().toISOString(),
    }),

  setSessionStatus: (sessionStatus, reason, owner) =>
    set((state) => {
      const resolvedOwner = owner ?? state.activeViewport?.owner ?? null;
      const lastTransition = state.sessionTransitions[state.sessionTransitions.length - 1];
      const timestamp = new Date().toISOString();

      const nextState: Partial<CharacterState> = {
        sessionStatus,
        lastInteraction: timestamp,
      };

      if (
        lastTransition &&
        lastTransition.status === sessionStatus &&
        lastTransition.reason === reason &&
        lastTransition.owner === resolvedOwner
      ) {
        return state;
      }

      const nextTransition: CharacterSessionTransition = {
        status: sessionStatus,
        reason,
        timestamp,
        owner: resolvedOwner,
      };

      return {
        ...nextState,
        sessionTransitions: [...state.sessionTransitions, nextTransition].slice(-50),
      } as CharacterState;
    }),

  bumpReattachToken: () =>
    set((state) => ({
      reattachToken: state.reattachToken + 1,
      lastInteraction: new Date().toISOString(),
    })),

  publishCharacterReadyEvent: (event) =>
    set((state) => ({
      lastCharacterReadyEvent: {
        ...event,
        version: (state.lastCharacterReadyEvent?.version ?? 0) + 1,
        timestamp: new Date().toISOString(),
      },
      lastInteraction: new Date().toISOString(),
    })),

  setCurrentAvatarPayloadHash: (currentAvatarPayloadHash) =>
    set({
      currentAvatarPayloadHash,
      lastInteraction: new Date().toISOString(),
    }),

  markAvatarPayloadApplied: (hash) =>
    set({
      lastAppliedAvatarHash: hash,
      lastInteraction: new Date().toISOString(),
    }),

  markAvatarPayloadFailed: (hash) => set({ lastFailedAvatarHash: hash }),

  invalidateAvatarPayloadApplication: () =>
    set({
      lastAppliedAvatarHash: null,
      lastInteraction: new Date().toISOString(),
    }),

  bumpDebugCounter: (counter) =>
    set((state) => ({
      debugCounters: {
        ...state.debugCounters,
        [counter]: state.debugCounters[counter] + 1,
      },
      lastInteraction: new Date().toISOString(),
    })),
}));

/**
 * Selectors
 * Zustand에서는 hook으로 직접 선택 가능하지만,
 * 복잡한 로직이 필요한 경우 selector 함수 제공
 */
export const selectIsCharacterReady = (state: CharacterState) =>
  state.isConnected && !state.isLoading && !state.error;

export const selectCharacterSpeed = (state: CharacterState) => state.characterState?.speed ?? 0;

export const selectCharacterMotion = (state: CharacterState) =>
  state.characterState?.motion ?? 'IDLE';

/**
 * ★ 캐릭터 전체 준비 상태 Selector
 * Renderer 준비 + Avatar 적용 + 에러 없음
 * View에서 이 selector만 사용하면 됨
 */
export const selectIsFullyReady = (state: CharacterState) =>
  state.isRendererReady && state.isAvatarReady && !state.error;

/**
 * ★ Renderer만 준비된 상태 Selector
 * 아바타 적용 전이지만 메시지 전송 가능
 */
export const selectCanSendMessage = (state: CharacterState) =>
  state.isRendererReady && !state.error;
