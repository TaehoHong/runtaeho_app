import type { Item } from '~/features/avatar';
import { getGeneratedJsSkiaCharacterRuntime } from '~/features/character/runtime/generatedJsSkiaCharacterRuntime';
import { useUnityStore } from '~/stores/unity/unityStore';

export interface UnityReadyEvent {
  nativeEvent: {
    ready?: boolean;
    message?: string;
    type?: string;
    timestamp?: string;
    target?: number;
  };
}

// Bootstrap can send an outfit before the canvas has mounted. The renderer
// acknowledges the sprites it actually submitted, including their hair tint.
interface PendingFrame {
  items: readonly Item[];
  hairColor: string | undefined;
  finish: (applied: boolean) => void;
}

let pendingFrame: PendingFrame | undefined;
let session = 0;

export const UnityBridge = {
  async syncReadyState(): Promise<boolean> {
    const requestedSession = session;
    const runtime = getGeneratedJsSkiaCharacterRuntime();
    const ready = runtime.isReady() || (await runtime.syncReady());
    if (requestedSession !== session) return false;
    if (useUnityStore.getState().isGameObjectReady !== ready) {
      useUnityStore.getState().setGameObjectReady(ready);
    }
    return ready;
  },

  changeAvatarAndWait(items: Item[], hairColor?: string): Promise<boolean> {
    pendingFrame?.finish(false);
    return new Promise<boolean>((resolve, reject) => {
      const request: PendingFrame = {
        items,
        hairColor,
        finish(applied) {
          if (pendingFrame !== request) return;
          clearTimeout(timeout);
          pendingFrame = undefined;
          resolve(applied);
        },
      };
      const timeout = setTimeout(() => request.finish(false), 5000);
      pendingFrame = request;
      getGeneratedJsSkiaCharacterRuntime()
        .syncAvatar(items, hairColor)
        .then((result) => {
          if (result === 'failed') request.finish(false);
        })
        .catch((error) => {
          if (pendingFrame !== request) return;
          clearTimeout(timeout);
          pendingFrame = undefined;
          reject(error);
        });
    });
  },

  acknowledgeAvatarFrame(items: readonly Item[], hairColor?: string): void {
    const request = pendingFrame;
    if (
      request &&
      request.hairColor === hairColor &&
      request.items.length === items.length &&
      request.items.every((item, index) => item === items[index])
    ) {
      request.finish(true);
    }
  },

  resetSession(): void {
    session++;
    pendingFrame?.finish(false);
    getGeneratedJsSkiaCharacterRuntime().resetSession();
  },
};

export type UnityBridgeInterface = typeof UnityBridge;
