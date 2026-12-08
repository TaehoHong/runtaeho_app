import type { Item } from '~/features/avatar';
import { resolveSpumAvatarSprites } from '../avatar/spumAvatarSpriteResolver';
import type { CharacterMotion } from './CharacterMotion';
import {
  bindSpumFrameDrawCommandAtlases,
  bindSpumFrameDrawCommandAssets,
  buildSpumFrameDrawCommands,
  buildSpumFrameRenderLayers,
  type SpumFrameAtlasManifest,
  type SpumFrameAssetManifest,
  type SpumFrameRenderLayers,
  type SpumFrameSpriteAsset,
} from '../rendering/spumFrameDrawCommands';
import {
  buildSpumCharacterFrame,
  type SpumCharacterFrame,
  type SpumCharacterFrameManifest,
} from '../rendering/spumCharacterFrame';
import type {
  CharacterRuntime,
  CharacterRuntimeRecoverConnectionOptions,
  CharacterRuntimeRunWhenReadyOptions,
  CharacterRuntimeSyncAvatarOptions,
  CharacterRuntimeWaitForReadyOptions,
} from './CharacterRuntime';

type JsCharacterBackground =
  | { type: 'scene'; value: string }
  | { type: 'color'; value: string }
  | { type: 'photo'; value: string };

export type JsCharacterRuntimeStateListener = () => void;

export interface JsCharacterRuntimeState {
  ready: boolean;
  avatar: {
    items: Item[];
    hairColor: string | undefined;
  };
  motion: CharacterMotion;
  pose: CharacterMotion;
  speed: number;
  normalizedTime: number;
  background: JsCharacterBackground | null;
  transform: {
    x: number;
    y: number;
    scale: number;
    rotation: number;
    visible: boolean;
  };
}

export interface JsCharacterRuntimeManifest extends SpumCharacterFrameManifest {
  spriteAssets?: readonly SpumFrameSpriteAsset[];
}

export interface JsCharacterRuntimeOptions {
  spumManifest?: JsCharacterRuntimeManifest;
  spumAssetManifest?: SpumFrameAssetManifest;
  spumAtlasManifest?: SpumFrameAtlasManifest;
  spriteAssets?: readonly SpumFrameSpriteAsset[];
  captureAvatar?: () => Promise<string>;
  prefabSource?: string;
  clearMissingSubSpriteSlots?: boolean;
}

const MIN_UNITY_SPEED = 3;
const MAX_UNITY_SPEED = 7;
const VALID_MOTIONS: readonly CharacterMotion[] = ['IDLE', 'MOVE', 'ATTACK', 'DAMAGED', 'DEATH'];

const createInitialState = (): JsCharacterRuntimeState => ({
  ready: true,
  avatar: {
    items: [],
    hairColor: undefined,
  },
  motion: 'IDLE',
  pose: 'IDLE',
  speed: 0,
  normalizedTime: 0,
  background: null,
  transform: {
    x: 0.5,
    // Scene root is anchored 4.5 units below center in the 10-unit camera.
    y: 0.95,
    scale: 1,
    rotation: 0,
    visible: true,
  },
});

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(value, max));

export class JsCharacterRuntime implements CharacterRuntime {
  private readonly spumManifest: JsCharacterRuntimeManifest | undefined;
  private readonly spumAssetManifest: SpumFrameAssetManifest | undefined;
  private readonly spumAtlasManifest: SpumFrameAtlasManifest | undefined;
  private readonly spriteAssets: readonly SpumFrameSpriteAsset[] | undefined;
  private readonly captureAvatarProvider: (() => Promise<string>) | undefined;
  private readonly prefabSource: string | undefined;
  private readonly clearMissingSubSpriteSlots: boolean;
  private readonly stateListeners = new Set<JsCharacterRuntimeStateListener>();
  private frameMotion: CharacterMotion = 'IDLE';
  private state = createInitialState();
  private sliderMode = false;
  private avatarRevision = 0;

  getAvatarRevision(): number {
    return this.avatarRevision;
  }

  resetSession(): void {
    this.state = createInitialState();
    this.frameMotion = 'IDLE';
    this.sliderMode = false;
    this.avatarRevision++;
    this.emitStateChange();
  }

  private play(motion: CharacterMotion): void {
    if (this.frameMotion !== motion || this.sliderMode) this.state.normalizedTime = 0;
    this.sliderMode = false;
    this.frameMotion = motion;
    this.state.motion = motion;
  }

  constructor(options: JsCharacterRuntimeOptions = {}) {
    this.spumManifest = options.spumManifest;
    this.spumAssetManifest = options.spumAssetManifest;
    this.spumAtlasManifest = options.spumAtlasManifest;
    this.spriteAssets = options.spriteAssets ?? options.spumManifest?.spriteAssets;
    this.captureAvatarProvider = options.captureAvatar;
    this.prefabSource = options.prefabSource;
    this.clearMissingSubSpriteSlots = options.clearMissingSubSpriteSlots ?? true;
  }

  getState(): JsCharacterRuntimeState {
    return {
      ...this.state,
      avatar: {
        items: [...this.state.avatar.items],
        hairColor: this.state.avatar.hairColor,
      },
      background: this.state.background ? { ...this.state.background } : null,
      transform: { ...this.state.transform },
    };
  }

  onStateChange(listener: JsCharacterRuntimeStateListener): () => void {
    this.stateListeners.add(listener);

    return () => {
      this.stateListeners.delete(listener);
    };
  }

  private emitStateChange(): void {
    for (const listener of this.stateListeners) {
      try {
        listener();
      } catch (error) {
        console.warn('[JsCharacterRuntime] State change listener failed:', error);
      }
    }
  }

  getCurrentFrame(): SpumCharacterFrame | null {
    if (!this.spumManifest) {
      return null;
    }

    return buildSpumCharacterFrame({
      manifest: this.spumManifest,
      motion: this.frameMotion,
      normalizedTime: this.state.normalizedTime,
      items: this.state.avatar.items,
      ...(this.state.avatar.hairColor ? { hairColor: this.state.avatar.hairColor } : {}),
      ...(this.prefabSource ? { prefabSource: this.prefabSource } : {}),
      clearMissingSubSpriteSlots: this.clearMissingSubSpriteSlots,
    });
  }

  getCurrentRenderLayers(frame = this.getCurrentFrame()): SpumFrameRenderLayers | null {
    if (!frame || (!this.spumAssetManifest && !this.spumAtlasManifest)) {
      return null;
    }

    const drawCommands = buildSpumFrameDrawCommands(
      frame,
      this.spriteAssets ? { spriteAssets: this.spriteAssets } : {},
    );
    if (this.spumAtlasManifest) {
      return buildSpumFrameRenderLayers(
        bindSpumFrameDrawCommandAtlases(drawCommands, this.spumAtlasManifest),
      );
    }

    if (!this.spumAssetManifest) {
      return null;
    }

    return buildSpumFrameRenderLayers(
      bindSpumFrameDrawCommandAssets(drawCommands, this.spumAssetManifest),
    );
  }

  isReady(): boolean {
    return this.state.ready;
  }

  async syncReady(): Promise<boolean> {
    this.state.ready = true;
    this.emitStateChange();
    return true;
  }

  onReady(callback: () => void): () => void {
    callback();
    return () => undefined;
  }

  onAvatarReady(callback: () => void): () => void {
    callback();
    return () => undefined;
  }

  async resetGameObjectReady(): Promise<void> {
    this.state.ready = false;
    this.emitStateChange();
  }

  async waitForReady(
    _options: CharacterRuntimeWaitForReadyOptions = {},
  ): Promise<{ ready: boolean; timedOut: boolean }> {
    this.state.ready = true;
    this.emitStateChange();
    return { ready: true, timedOut: false };
  }

  async runWhenReady(
    task: () => void | Promise<void>,
    _options: CharacterRuntimeRunWhenReadyOptions = {},
  ): Promise<boolean> {
    await this.waitForReady();

    try {
      await task();
      return true;
    } catch {
      return false;
    }
  }

  supportsAvatar(items: readonly Item[]): boolean {
    if (!items.length || !this.spumManifest) return true;
    const { unresolved } = resolveSpumAvatarSprites({
      items,
      itemSprites: this.spumManifest.itemSprites,
    });
    if (!unresolved.length) return true;
    console.warn('[Avatar] Outfit references unavailable SPUM sprites', unresolved);
    return false;
  }

  async syncAvatar(
    items: Item[],
    hairColor?: string,
    _options: CharacterRuntimeSyncAvatarOptions = {},
  ): Promise<'applied' | 'empty' | 'failed'> {
    if (!this.supportsAvatar(items)) return 'failed';
    this.avatarRevision++;
    this.state.avatar = {
      items: [...items],
      hairColor,
    };
    this.emitStateChange();

    return items.length > 0 || !!hairColor ? 'applied' : 'empty';
  }

  async recoverConnection(
    _options: CharacterRuntimeRecoverConnectionOptions = {},
  ): Promise<{ valid: boolean; recovered: boolean; usedForceReset: boolean }> {
    this.state.ready = true;
    this.emitStateChange();
    return { valid: true, recovered: true, usedForceReset: false };
  }

  async resetReadyAndResync(): Promise<void> {
    this.state.ready = true;
    this.emitStateChange();
  }

  async initCharacter(items: Item[], hairColor?: string): Promise<void> {
    await this.syncAvatar(items, hairColor);
    await this.stopCharacter();
  }

  async setCharacterSpeed(speed: number): Promise<void> {
    if (speed <= 0) {
      this.state.speed = 0;
      this.play('IDLE');
      this.emitStateChange();
      return;
    }

    this.state.speed = clamp(speed, MIN_UNITY_SPEED, MAX_UNITY_SPEED);
    this.play('MOVE');
    this.emitStateChange();
  }

  async stopCharacter(): Promise<void> {
    this.state.speed = 0;
    this.play('IDLE');
    this.emitStateChange();
  }

  async setCharacterMotion(motion: CharacterMotion): Promise<void> {
    if (!VALID_MOTIONS.includes(motion)) {
      throw new Error(`Invalid motion: ${motion}`);
    }

    this.play(motion);
    this.state.normalizedTime = 0;
    this.emitStateChange();
  }

  async setPoseForSlider(poseName: CharacterMotion): Promise<void> {
    if (!VALID_MOTIONS.includes(poseName)) {
      throw new Error(`Invalid pose: ${poseName}`);
    }

    this.sliderMode = true;
    this.state.normalizedTime = 0;
    this.state.pose = poseName;
    this.frameMotion = poseName;
    this.emitStateChange();
  }

  async setAnimationNormalizedTime(normalizedTime: number): Promise<void> {
    this.state.normalizedTime = clamp(normalizedTime, 0, 1);
    this.emitStateChange();
  }

  advanceAnimationTime(deltaSeconds: number): void {
    if (this.sliderMode || deltaSeconds <= 0) {
      return;
    }

    const durationSeconds = this.spumManifest?.animations[this.frameMotion]?.durationSeconds;
    if (!durationSeconds || durationSeconds <= 0) {
      return;
    }

    // CharactorManager.SetSpeed divides running speed by ten. Non-running
    // motions play at the animator's normal rate, including idle breathing.
    const playbackRate =
      this.frameMotion === 'MOVE' && this.state.speed > 0 ? this.state.speed / 10 : 1;
    const nextTime = this.state.normalizedTime + (deltaSeconds * playbackRate) / durationSeconds;
    if (nextTime >= 1 && this.frameMotion !== 'IDLE' && this.frameMotion !== 'MOVE') {
      this.play('IDLE');
    } else {
      this.state.normalizedTime = nextTime % 1;
    }
    this.emitStateChange();
  }

  async changeAvatar(items: Item[], hairColor?: string): Promise<void> {
    await this.syncAvatar(items, hairColor);
  }

  async setBackground(backgroundId: string): Promise<void> {
    this.state.background = { type: 'scene', value: backgroundId };
    this.emitStateChange();
  }

  async setBackgroundColor(colorHex: string): Promise<void> {
    this.state.background = { type: 'color', value: colorHex };
    this.emitStateChange();
  }

  async setBackgroundFromPhoto(base64Image: string): Promise<void> {
    this.state.background = { type: 'photo', value: base64Image };
    this.emitStateChange();
  }

  async setCharacterPosition(x: number, y: number): Promise<void> {
    this.state.transform = {
      ...this.state.transform,
      x,
      y,
    };
    this.emitStateChange();
  }

  async setCharacterScale(scale: number): Promise<void> {
    this.state.transform = {
      ...this.state.transform,
      scale,
    };
    this.emitStateChange();
  }

  async setCharacterRotation(rotation: number): Promise<void> {
    this.state.transform = {
      ...this.state.transform,
      rotation,
    };
    this.emitStateChange();
  }

  async setCharacterVisible(visible: boolean): Promise<void> {
    this.state.transform = {
      ...this.state.transform,
      visible,
    };
    this.emitStateChange();
  }

  async captureAvatar(): Promise<string> {
    if (this.captureAvatarProvider) {
      return this.captureAvatarProvider();
    }

    throw new Error('JS character capture is not implemented');
  }
}
