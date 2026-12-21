import type { Item } from '~/features/avatar';
import { resolveSproutSlots } from '../avatar/sproutSlots';
import { resolveSpumAvatarSprites } from '../avatar/spumAvatarSpriteResolver';
import { isCharacterMotion, MOTIONS, type CharacterMotion } from './CharacterMotion';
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
  sprout?: boolean;
  spumManifest?: JsCharacterRuntimeManifest;
  spumAssetManifest?: SpumFrameAssetManifest;
  spumAtlasManifest?: SpumFrameAtlasManifest;
  spriteAssets?: readonly SpumFrameSpriteAsset[];
  captureAvatar?: () => Promise<string>;
  prefabSource?: string;
  clearMissingSubSpriteSlots?: boolean;
}

const MIN_CHARACTER_SPEED = 3;
const MAX_CHARACTER_SPEED = 7;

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
  private finishLoop: (() => void) | null = null;
  private avatarRevision = 0;

  getAvatarRevision(): number {
    return this.avatarRevision;
  }

  resetSession(): void {
    this.state = createInitialState();
    this.frameMotion = 'IDLE';
    this.sliderMode = false;
    this.finishLoop = null;
    this.avatarRevision++;
    this.emitStateChange();
  }

  private play(motion: CharacterMotion): void {
    if (this.frameMotion !== motion || this.sliderMode) this.state.normalizedTime = 0;
    this.sliderMode = false;
    this.finishLoop = null;
    this.frameMotion = motion;
    this.state.motion = motion;
  }

  private readonly sprout: boolean;

  get sproutMotion(): CharacterMotion | undefined {
    return this.sprout ? this.frameMotion : undefined;
  }

  constructor(options: JsCharacterRuntimeOptions = {}) {
    this.sprout = options.sprout ?? false;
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
    if (!this.spumManifest?.animations[this.frameMotion]) {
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

  async resetRendererReady(): Promise<void> {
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
    if (this.sprout && resolveSproutSlots(items)) return true;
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
    this.state.speed = clamp(speed, MIN_CHARACTER_SPEED, this.sprout ? 24 : MAX_CHARACTER_SPEED);
    this.play('MOVE');
    this.emitStateChange();
  }

  async stopCharacter(): Promise<void> {
    this.state.speed = 0;
    this.play('IDLE');
    this.emitStateChange();
  }

  startFinishCelebration(): () => void {
    const end = () => {
      // Another screen may already own the same ATTACK animation.
      if (this.finishLoop === end) void this.stopCharacter();
    };
    this.play('ATTACK');
    this.finishLoop = end;
    this.state.speed = 0;
    this.state.normalizedTime = 0;
    this.emitStateChange();
    return end;
  }

  async setCharacterMotion(motion: CharacterMotion): Promise<void> {
    if (!isCharacterMotion(motion)) {
      throw new Error(`Invalid motion: ${motion}`);
    }

    if (motion !== 'MOVE') this.state.speed = 0;
    this.play(motion);
    this.state.normalizedTime = 0;
    this.emitStateChange();
  }

  async setPoseForSlider(poseName: CharacterMotion): Promise<void> {
    if (!isCharacterMotion(poseName)) {
      throw new Error(`Invalid pose: ${poseName}`);
    }

    this.sliderMode = true;
    this.finishLoop = null;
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

    const durationSeconds = this.sprout
      ? MOTIONS[this.frameMotion].seconds
      : this.spumManifest?.animations[this.frameMotion]?.durationSeconds;
    if (!durationSeconds || durationSeconds <= 0) {
      return;
    }

    // Sprout's reference stride is 0.64 s at 10 km/h. Limit cadence, not recorded speed.
    const playbackRate =
      this.frameMotion !== 'MOVE' || this.state.speed <= 0
        ? 1
        : this.sprout
          ? 0.6 + this.state.speed * 0.04
          : this.state.speed / 10;
    const nextTime = this.state.normalizedTime + (deltaSeconds * playbackRate) / durationSeconds;
    if (
      nextTime >= 1 &&
      !this.finishLoop &&
      this.frameMotion !== 'IDLE' &&
      this.frameMotion !== 'MOVE' &&
      this.frameMotion !== 'BREATHE' &&
      !(this.sprout && this.frameMotion === 'DEATH')
    ) {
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
