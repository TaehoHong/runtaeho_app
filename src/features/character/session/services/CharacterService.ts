import type { Item } from '~/features/avatar';
import type {
  CharacterMotion,
  CharacterRuntimeRecoverConnectionOptions,
  CharacterRuntimeSyncAvatarOptions,
  CharacterRuntimeWaitForReadyOptions,
} from '~/features/character/runtime/CharacterRuntime';
import { getGeneratedJsSkiaCharacterRuntime as runtime } from '~/features/character/runtime/generatedJsSkiaCharacterRuntime';
import { useCharacterStore } from '~/stores/character/characterStore';
import { CharacterBridge } from '../bridge/CharacterBridge';
import { characterSessionController } from './CharacterSessionController';

type AvatarPayload = { items: Item[]; hairColor?: string };
type AvatarResult = 'applied' | 'empty' | 'unsupported' | 'failed';

interface AvatarRequest {
  payload: AvatarPayload;
  session: number;
  resolve: (result: AvatarResult) => void;
}

/** Maintains the app's existing screen and session contract over the SPUM canvas. */
export class CharacterService {
  private session = 0;
  private displayedAvatarPayload: AvatarPayload | null = null;
  private latestAvatarPayload: AvatarPayload | null = null;
  private activeRequest: AvatarRequest | null = null;
  private queuedRequest: AvatarRequest | null = null;

  isReady(): boolean {
    return useCharacterStore.getState().isRendererReady;
  }

  syncReady(): Promise<boolean> {
    return CharacterBridge.syncReadyState();
  }

  async resetRendererReady(): Promise<void> {
    useCharacterStore.getState().resetReadyStates();
    await runtime().resetRendererReady();
  }

  async resetReadyAndResync(): Promise<void> {
    await this.resetRendererReady();
    await this.syncReady();
  }

  async recoverConnection(options?: CharacterRuntimeRecoverConnectionOptions) {
    const result = await runtime().recoverConnection(options);
    await this.syncReady();
    return result;
  }

  async waitForReady(options: CharacterRuntimeWaitForReadyOptions = {}) {
    const session = this.session;
    if (!(await this.syncReady()) || session !== this.session) {
      return { ready: false, timedOut: false };
    }
    const startedAt = Date.now();
    while (options.waitForAvatar && !useCharacterStore.getState().isAvatarReady) {
      const { currentAvatarPayloadHash, lastFailedAvatarHash } = useCharacterStore.getState();
      if (
        session !== this.session ||
        (currentAvatarPayloadHash && currentAvatarPayloadHash === lastFailedAvatarHash)
      ) {
        return { ready: false, timedOut: false };
      }
      if (options.timeoutMs && Date.now() - startedAt >= options.timeoutMs) {
        return { ready: false, timedOut: true };
      }
      await new Promise((resolve) => setTimeout(resolve, options.pollIntervalMs ?? 100));
    }
    return { ready: session === this.session, timedOut: false };
  }

  async runWhenReady(
    task: () => void | Promise<void>,
    options?: CharacterRuntimeWaitForReadyOptions,
  ) {
    const session = this.session;
    if (!(await this.waitForReady(options)).ready || session !== this.session) return false;
    try {
      await task();
      return true;
    } catch (error) {
      console.error('[Avatar] Failed to apply character operation', error);
      return false;
    }
  }

  getLatestAvatarPayload(): AvatarPayload | null {
    return this.latestAvatarPayload;
  }

  async syncAvatar(
    items: Item[],
    hairColor?: string,
    options: CharacterRuntimeSyncAvatarOptions = {},
  ): Promise<AvatarResult> {
    const session = this.session;
    const payload: AvatarPayload = { items, ...(hairColor ? { hairColor } : {}) };
    this.latestAvatarPayload = payload;
    characterSessionController.setCurrentAvatarPayload(payload);
    if (options.waitForReady !== false && !(await this.waitForReady(options.readyOptions)).ready)
      return 'failed';
    if (session !== this.session || payload !== this.latestAvatarPayload) return 'failed';
    useCharacterStore.getState().setAvatarReady(false);
    return new Promise((resolve) => {
      const request = { payload, session, resolve };
      if (this.activeRequest) {
        this.queuedRequest?.resolve('failed');
        this.queuedRequest = request;
      } else {
        void this.applyAvatar(request);
      }
    });
  }

  private async applyAvatar(request: AvatarRequest): Promise<void> {
    this.activeRequest = request;
    const { payload } = request;
    let result: AvatarResult = 'failed';
    try {
      const supported =
        payload.items.every((item) => item?.name && item.itemType && item.unityFilePath) &&
        runtime().supportsAvatar(payload.items);
      // A retired server item must not trap bootstrap in retries or strip an existing outfit.
      const displayed = supported ? payload : (this.displayedAvatarPayload ?? { items: [] });
      const submitted = await CharacterBridge.changeAvatarAndWait(
        displayed.items,
        displayed.hairColor,
      );
      if (submitted && request.session === this.session) {
        this.displayedAvatarPayload = displayed;
        characterSessionController.markAvatarApplied(displayed);
        if (payload === this.latestAvatarPayload) {
          this.latestAvatarPayload = displayed;
          characterSessionController.setCurrentAvatarPayload(displayed);
          useCharacterStore.getState().setAvatarReady(true);
        }
        result = supported
          ? payload.items.length || payload.hairColor
            ? 'applied'
            : 'empty'
          : 'unsupported';
      }
    } catch (error) {
      console.error('[Avatar] Failed to apply outfit', error);
    } finally {
      if (
        result === 'failed' &&
        payload === this.latestAvatarPayload &&
        request.session === this.session
      ) {
        useCharacterStore
          .getState()
          .markAvatarPayloadFailed(characterSessionController.computeAvatarPayloadHash(payload));
      }
      request.resolve(result);
      if (this.activeRequest === request) {
        this.activeRequest = null;
        const next = this.queuedRequest;
        this.queuedRequest = null;
        if (next) void this.applyAvatar(next);
      }
    }
  }

  resetSession(): void {
    this.session++;
    this.latestAvatarPayload = null;
    this.displayedAvatarPayload = null;
    this.queuedRequest?.resolve('failed');
    this.queuedRequest = null;
    this.activeRequest?.resolve('failed');
    this.activeRequest = null;
    CharacterBridge.resetSession();
  }

  async initCharacter(items: Item[], hairColor?: string): Promise<void> {
    const session = this.session;
    await this.syncAvatar(items, hairColor);
    if (session === this.session) await this.stopCharacter();
  }

  async changeAvatar(items: Item[], hairColor?: string): Promise<void> {
    await this.syncAvatar(items, hairColor);
  }

  setCharacterSpeed(speed: number) {
    return runtime().setCharacterSpeed(speed);
  }
  stopCharacter() {
    return runtime().stopCharacter();
  }
  startFinishCelebration() {
    return runtime().startFinishCelebration();
  }
  setCharacterMotion(motion: CharacterMotion) {
    return runtime().setCharacterMotion(motion);
  }
  setPoseForSlider(pose: CharacterMotion) {
    return runtime().setPoseForSlider(pose);
  }
  setAnimationNormalizedTime(time: number) {
    return runtime().setAnimationNormalizedTime(time);
  }
  setBackground(scene: string) {
    return runtime().setBackground(scene);
  }
  setBackgroundColor(color: string) {
    return runtime().setBackgroundColor(color);
  }
  setBackgroundFromPhoto(base64: string) {
    return runtime().setBackgroundFromPhoto(base64);
  }

  // Screens supply Y-up camera coordinates. The mirrored SPUM rig retains the screen rotation direction.
  setCharacterPosition(x: number, y: number) {
    return runtime().setCharacterPosition(x, 1 - y);
  }
  setCharacterRotation(degrees: number) {
    return runtime().setCharacterRotation(degrees);
  }
  setCharacterScale(scale: number) {
    return runtime().setCharacterScale(Math.max(0.5, Math.min(2.5, scale)));
  }
  setCharacterVisible(visible: boolean) {
    return runtime().setCharacterVisible(visible);
  }
  async captureAvatar(): Promise<string> {
    return (await runtime().captureAvatar()).replace(/^data:image\/png;base64,/, '');
  }
}

export const characterService = new CharacterService();
